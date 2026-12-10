package speech

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"server/internal/config"
	"server/internal/modules/desktop"
	"server/internal/modules/settings"
)

type indexProcess struct {
	cancel context.CancelFunc
	done   chan struct{}
	config config.IndexTTS
}

type IndexTTSService struct {
	Settings *settings.Service
	Desktop  *desktop.Module
	mu       sync.Mutex
	process  *indexProcess
	closed   bool
	logMu    sync.Mutex
	pickMu   sync.Mutex
	logs     string
}

func (s *IndexTTSService) configuration() (config.IndexTTS, bool, error) {
	value, err := s.Settings.Get()
	result := config.DefaultIndexTTS()
	if value.Speech.IndexTTS != nil {
		result = *value.Speech.IndexTTS
	}
	return result, value.Speech.TTSProvider == "indextts", err
}

// 限制日志尾部大小，模型加载期间可反复查询。
func (s *IndexTTSService) Write(data []byte) (int, error) {
	s.logMu.Lock()
	defer s.logMu.Unlock()
	s.logs += string(data)
	if len(s.logs) > 16000 {
		s.logs = s.logs[len(s.logs)-16000:]
	}
	return len(data), nil
}

func indexRequest(ctx context.Context, cfg config.IndexTTS, method, path string, body io.Reader, contentType string, timeout time.Duration) (*http.Response, error) {
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, strings.TrimRight(cfg.BaseURL, "/")+path, body)
	if err != nil {
		return nil, err
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	return (&http.Client{
		Timeout: timeout,
		// 保持请求落在已配置的本机服务上。
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}).Do(req)
}

type indexHealth struct {
	Status string `json:"status"`
	Model  string `json:"model"`
	Device string `json:"device"`
	Busy   bool   `json:"busy"`
}

func indexHealthCheck(ctx context.Context, cfg config.IndexTTS) (indexHealth, error) {
	var health indexHealth
	response, err := indexRequest(ctx, cfg, http.MethodGet, "/health", nil, "", 1500*time.Millisecond)
	if err != nil {
		return health, errors.New("无法连接 Qwen3-TTS 服务，请检查地址或启动服务")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK ||
		json.NewDecoder(io.LimitReader(response.Body, 64<<10)).Decode(&health) != nil ||
		health.Status != "ok" || strings.TrimSpace(health.Model) == "" {
		return health, errors.New("Qwen3-TTS 尚未就绪，请查看服务日志")
	}
	return health, nil
}

func (s *IndexTTSService) save(cfg config.IndexTTS, useDefault *bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.process != nil && (s.process.config.Directory != cfg.Directory || s.process.config.BaseURL != cfg.BaseURL) {
		return errors.New("请先停止工作台启动的服务，再更改目录或地址")
	}
	return s.Settings.SaveIndexTTS(cfg, useDefault)
}

func (s *IndexTTSService) start(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return errors.New("Studio 正在退出")
	}
	if s.process != nil {
		return errors.New("Qwen3-TTS 已在启动或运行中")
	}
	cfg, _, err := s.configuration()
	if err != nil {
		return err
	}
	if err := cfg.Validate(); err != nil {
		return err
	}
	if _, err := indexHealthCheck(ctx, cfg); err == nil {
		return nil
	}
	if !filepath.IsAbs(cfg.Directory) {
		return errors.New("请先选择 Qwen3-TTS 项目目录")
	}
	script := filepath.Join(cfg.Directory, "api_server.py")
	if info, err := os.Stat(script); err != nil || !info.Mode().IsRegular() {
		return errors.New("所选目录中没有 api_server.py，请选择 Qwen3-TTS API 项目根目录")
	}
	python := filepath.Join(cfg.Directory, ".venv", "bin", "python")
	if runtime.GOOS == "windows" {
		python = filepath.Join(cfg.Directory, ".venv", "Scripts", "python.exe")
	}
	if info, err := os.Stat(python); err != nil || !info.Mode().IsRegular() {
		return errors.New("所选目录中没有 .venv Python 环境，请先完成 Qwen3-TTS 环境安装")
	}
	address, _ := url.Parse(cfg.BaseURL)
	port := address.Port()
	if port == "" {
		port = "80"
	}
	listener, err := net.Listen("tcp", net.JoinHostPort(address.Hostname(), port))
	if err != nil {
		return fmt.Errorf("Qwen3-TTS 端口 %s 已被占用，请检查服务状态", port)
	}
	listener.Close()
	processCtx, cancel := context.WithCancel(context.Background())
	cmd := exec.CommandContext(processCtx, python, "-u", script)
	cmd.Dir = cfg.Directory
	cmd.WaitDelay = 2 * time.Second
	configureIndexProcess(cmd)
	cmd.Env = indexServerEnvironment(os.Environ(), address.Hostname(), port)
	cmd.Stdout, cmd.Stderr = s, s
	s.logMu.Lock()
	s.logs = ""
	s.logMu.Unlock()
	if err := cmd.Start(); err != nil {
		cancel()
		return fmt.Errorf("无法启动 Qwen3-TTS Python 服务: %w", err)
	}
	run := &indexProcess{cancel: cancel, done: make(chan struct{}), config: cfg}
	s.process = run
	go func() {
		err := cmd.Wait()
		if err != nil && processCtx.Err() == nil {
			_, _ = s.Write([]byte("\nQwen3-TTS 服务退出: " + err.Error()))
		}
		cancel()
		s.mu.Lock()
		s.process = nil
		close(run.done)
		s.mu.Unlock()
	}()
	return nil
}

func indexServerEnvironment(environment []string, host, port string) []string {
	result := make([]string, 0, len(environment)+3)
	for _, variable := range environment {
		name := strings.ToUpper(strings.SplitN(variable, "=", 2)[0])
		switch name {
		case "INDEXTTS_HOST", "INDEXTTS_PORT", "QWEN3_TTS_HOST", "QWEN3_TTS_PORT", "PYTHONIOENCODING":
			continue
		default:
			result = append(result, variable)
		}
	}
	return append(result, "QWEN3_TTS_HOST="+host, "QWEN3_TTS_PORT="+port, "PYTHONIOENCODING=utf-8")
}

func (s *IndexTTSService) stop() error {
	s.mu.Lock()
	run := s.process
	s.mu.Unlock()
	if run == nil {
		return errors.New("当前服务由外部启动，请在原启动窗口管理")
	}
	run.cancel()
	<-run.done
	return nil
}

func (s *IndexTTSService) Close() {
	s.mu.Lock()
	s.closed = true
	run := s.process
	s.mu.Unlock()
	if run != nil {
		run.cancel()
		<-run.done
	}
}
