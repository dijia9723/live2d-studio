package config

import (
	"fmt"
	"math"
	"net"
	"net/url"
	"strings"
)

type IndexTTS struct {
	Directory string  `json:"directory"`
	BaseURL   string  `json:"base_url"`
	Voice     string  `json:"voice"`
	Speed     float64 `json:"speed"`
	Language  string  `json:"language"`
}

func DefaultIndexTTS() IndexTTS {
	return IndexTTS{BaseURL: "http://127.0.0.1:8001", Voice: "vivian", Speed: 1, Language: "auto"}
}

func (v IndexTTS) Validate() error {
	u, err := url.Parse(v.BaseURL)
	if err != nil || u.Scheme != "http" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
		(u.Path != "" && u.Path != "/") || (u.Hostname() != "localhost" && (net.ParseIP(u.Hostname()) == nil || !net.ParseIP(u.Hostname()).IsLoopback())) {
		return fmt.Errorf("Qwen3-TTS 服务地址请填写本机 HTTP 地址，例如 http://127.0.0.1:8001")
	}
	if len(v.Directory) > 4096 || strings.ContainsRune(v.Directory, 0) || len(v.Voice) > 160 {
		return fmt.Errorf("Qwen3-TTS 目录或音色无效")
	}
	if math.IsNaN(v.Speed) || math.IsInf(v.Speed, 0) || v.Speed < 0.5 || v.Speed > 2 {
		return fmt.Errorf("Qwen3-TTS 语速范围为 0.5–2")
	}
	switch v.Language {
	case "auto", "zh", "en", "ja", "ko", "de", "fr", "ru", "pt", "es", "it":
		return nil
	default:
		return fmt.Errorf("请选择 Qwen3-TTS 支持的语言")
	}
}
