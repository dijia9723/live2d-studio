package speech

import (
	"bytes"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"server/internal/config"
	"server/internal/middleware"
	"server/internal/pkg"

	"github.com/gin-gonic/gin"
)

func (m *Module) registerIndexTTS(r *gin.RouterGroup) {
	if m.IndexTTS == nil {
		return
	}
	group := r.Group("/speech/indextts", middleware.WorkspaceOnly(m.IndexTTS.Desktop.Available))
	group.GET("", m.indexStatus)
	group.PUT("", m.saveIndexTTS)
	group.POST("/directory", m.pickIndexDirectory)
	group.POST("/start", func(c *gin.Context) {
		if err := m.IndexTTS.start(c.Request.Context()); err != nil {
			pkg.Fail(c, 409, err.Error())
			return
		}
		m.indexStatus(c)
	})
	group.POST("/stop", func(c *gin.Context) {
		if err := m.IndexTTS.stop(); err != nil {
			pkg.Fail(c, 409, err.Error())
			return
		}
		m.indexStatus(c)
	})
	group.GET("/voices", m.indexVoices)
	group.POST("/voices", m.uploadIndexVoice)
	group.DELETE("/voices/:id", m.deleteIndexVoice)
	group.POST("/synthesize", func(c *gin.Context) {
		var req struct {
			Text  string `json:"text"`
			Voice string `json:"voice"`
		}
		if c.ShouldBindJSON(&req) != nil {
			pkg.Fail(c, 400, "试听参数无效")
			return
		}
		m.indexAudio(c, req.Text, req.Voice)
	})
}

func (m *Module) indexStatus(c *gin.Context) {
	cfg, isDefault, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	health, healthErr := indexHealthCheck(c.Request.Context(), cfg)
	m.IndexTTS.mu.Lock()
	managed := m.IndexTTS.process != nil
	m.IndexTTS.mu.Unlock()
	m.IndexTTS.logMu.Lock()
	logs := m.IndexTTS.logs
	m.IndexTTS.logMu.Unlock()
	message := ""
	if healthErr != nil {
		message = healthErr.Error()
	}
	pkg.OK(c, gin.H{
		"config": cfg, "default_tts": isDefault, "ready": healthErr == nil,
		"busy": health.Busy, "device": health.Device, "model": health.Model,
		"managed": managed, "can_choose": m.IndexTTS.Desktop.Available(),
		"logs": logs, "message": message,
	})
}

func (m *Module) saveIndexTTS(c *gin.Context) {
	var req struct {
		Config     config.IndexTTS `json:"config"`
		DefaultTTS *bool           `json:"default_tts"`
	}
	if c.ShouldBindJSON(&req) != nil {
		pkg.Fail(c, 400, "Qwen3-TTS 配置格式无效")
		return
	}
	req.Config.BaseURL = strings.TrimRight(strings.TrimSpace(req.Config.BaseURL), "/")
	req.Config.Directory = strings.TrimSpace(req.Config.Directory)
	req.Config.Voice = strings.TrimSpace(req.Config.Voice)
	if err := m.IndexTTS.save(req.Config, req.DefaultTTS); err != nil {
		pkg.Fail(c, 400, err.Error())
		return
	}
	m.indexStatus(c)
}

func (m *Module) pickIndexDirectory(c *gin.Context) {
	if !m.IndexTTS.pickMu.TryLock() {
		pkg.Fail(c, 409, "目录选择器已打开")
		return
	}
	defer m.IndexTTS.pickMu.Unlock()
	cfg, _, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	directory, err := m.IndexTTS.Desktop.PickDirectory("选择 Qwen3-TTS 项目目录（含 api_server.py）", cfg.Directory)
	if err != nil {
		pkg.Fail(c, 409, err.Error())
		return
	}
	pkg.OK(c, gin.H{"directory": directory})
}

func indexFailure(c *gin.Context, resp *http.Response) {
	var detail struct {
		Message string `json:"message"`
		Detail  string `json:"detail"`
		Error   struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 16<<10)).Decode(&detail)
	message := detail.Error.Message
	if message == "" {
		message = detail.Message
	}
	if message == "" {
		message = detail.Detail
	}
	if message == "" {
		message = "Qwen3-TTS 请求失败，请检查服务日志"
	}
	status := resp.StatusCode
	if status < 400 || status >= 500 {
		status = http.StatusBadGateway
	}
	pkg.Fail(c, status, message)
}

func (m *Module) indexVoices(c *gin.Context) {
	cfg, _, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	resp, err := indexRequest(c.Request.Context(), cfg, "GET", "/v1/voices", nil, "", 5*time.Second)
	if err != nil {
		pkg.Fail(c, 502, "无法读取 Qwen3-TTS 音色，请检查服务状态")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		indexFailure(c, resp)
		return
	}
	var result struct {
		Data []json.RawMessage `json:"data"`
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result) != nil || result.Data == nil {
		pkg.Fail(c, 502, "Qwen3-TTS 返回了无效音色列表")
		return
	}
	pkg.OK(c, result.Data)
}

func (m *Module) uploadIndexVoice(c *gin.Context) {
	kind, _, err := mime.ParseMediaType(c.ContentType())
	if err != nil || kind != "multipart/form-data" {
		pkg.Fail(c, 400, "请上传参考音频")
		return
	}
	cfg, _, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 25<<20)
	resp, err := indexRequest(c.Request.Context(), cfg, "POST", "/v1/voices", c.Request.Body, c.GetHeader("Content-Type"), 60*time.Second)
	if err != nil {
		pkg.Fail(c, 502, "上传参考音频失败，请检查服务状态与文件大小")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		indexFailure(c, resp)
		return
	}
	var result json.RawMessage
	if json.NewDecoder(io.LimitReader(resp.Body, 64<<10)).Decode(&result) != nil {
		pkg.Fail(c, 502, "Qwen3-TTS 返回了无效音色")
		return
	}
	pkg.OK(c, result)
}

func (m *Module) deleteIndexVoice(c *gin.Context) {
	voiceID := strings.TrimSpace(c.Param("id"))
	if voiceID == "" || len(voiceID) > 160 {
		pkg.Fail(c, 400, "音色 ID 无效")
		return
	}
	cfg, _, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	resp, err := indexRequest(c.Request.Context(), cfg, http.MethodDelete, "/v1/voices/"+url.PathEscape(voiceID), nil, "", 10*time.Second)
	if err != nil {
		pkg.Fail(c, 502, "删除克隆音色失败，请检查 Qwen3-TTS 服务状态")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		indexFailure(c, resp)
		return
	}
	var result json.RawMessage
	if json.NewDecoder(io.LimitReader(resp.Body, 16<<10)).Decode(&result) != nil {
		pkg.Fail(c, 502, "Qwen3-TTS 返回了无效音色删除结果")
		return
	}
	pkg.OK(c, result)
}

func (m *Module) indexAudio(c *gin.Context, text, voice string) {
	text = strings.TrimSpace(text)
	if text == "" || utf8.RuneCountInString(text) > 10000 || strings.ContainsRune(text, 0) {
		pkg.Fail(c, 400, "请输入 1–10000 字的朗读文本")
		return
	}
	if m.IndexTTS == nil {
		pkg.Fail(c, 503, "Qwen3-TTS 工作台未启用")
		return
	}
	cfg, _, err := m.IndexTTS.configuration()
	if err != nil {
		pkg.Fail(c, 500, "读取 Qwen3-TTS 设置失败")
		return
	}
	if voice == "" {
		voice = cfg.Voice
	}
	if voice == "" {
		pkg.Fail(c, 400, "请先在 Qwen3-TTS 工作台选择音色")
		return
	}
	health, healthErr := indexHealthCheck(c.Request.Context(), cfg)
	if healthErr != nil {
		pkg.Fail(c, 502, healthErr.Error())
		return
	}
	body, err := json.Marshal(gin.H{
		"model": health.Model, "input": text, "voice": voice,
		"response_format": "wav", "speed": cfg.Speed, "lang": cfg.Language,
	})
	if err != nil {
		pkg.Fail(c, 400, "Qwen3-TTS 配置无效")
		return
	}
	resp, err := indexRequest(c.Request.Context(), cfg, "POST", "/v1/audio/speech", bytes.NewReader(body), "application/json", 180*time.Second)
	if err != nil {
		if c.Request.Context().Err() != nil {
			return
		}
		pkg.Fail(c, 502, "Qwen3-TTS 合成失败或超时，请查看工作台服务状态")
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		indexFailure(c, resp)
		return
	}
	wav, err := io.ReadAll(io.LimitReader(resp.Body, (30<<20)+1))
	if err != nil || len(wav) < 44 || len(wav) > 30<<20 ||
		!bytes.Equal(wav[:4], []byte("RIFF")) || !bytes.Equal(wav[8:12], []byte("WAVE")) {
		if c.Request.Context().Err() == nil {
			pkg.Fail(c, 502, "Qwen3-TTS 返回了无效 WAV 音频")
		}
		return
	}
	c.Data(http.StatusOK, "audio/wav", wav)
}
