package tests

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"server/internal/config"
	"server/internal/model"
)

func TestIndexTTSWorkbenchAndCharacterSpeech(t *testing.T) {
	requestedVoice := ""
	deletedVoice := ""
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"status":"ok","model":"qwen3-tts-flash-0.6b","device":"cuda:0"}`))
		case "/v1/voices":
			_, _ = w.Write([]byte(`{"data":[{"id":"vivian","name":"Vivian"}]}`))
		case "/v1/audio/speech":
			var payload struct {
				Model  string  `json:"model"`
				Voice  string  `json:"voice"`
				Speed  float64 `json:"speed"`
				Format string  `json:"response_format"`
			}
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				t.Error(err)
			}
			requestedVoice = payload.Voice
			if payload.Model != "qwen3-tts-flash-0.6b" || payload.Speed != 1.25 || payload.Format != "wav" {
				t.Errorf("unexpected synthesis options: %+v", payload)
			}
			wav := make([]byte, 48)
			copy(wav, "RIFF")
			copy(wav[8:], "WAVE")
			_, _ = w.Write(wav)
		case "/v1/voices/voice_02":
			if r.Method != http.MethodDelete {
				t.Errorf("unexpected voice request method: %s", r.Method)
			}
			deletedVoice = strings.TrimPrefix(r.URL.Path, "/v1/voices/")
			_, _ = w.Write([]byte(`{"id":"voice_02","deleted":true}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer upstream.Close()
	app := newApp(t)
	value := config.DefaultIndexTTS()
	value.BaseURL, value.Speed = upstream.URL, 1.25
	response := request(t, app, "PUT", "/speech/indextts", map[string]any{"config": value, "default_tts": true})
	status := decode[struct {
		Ready   bool `json:"ready"`
		Default bool `json:"default_tts"`
	}](t, response)
	if !status.Ready || !status.Default {
		t.Fatal(response.Body.String())
	}
	response = request(t, app, "GET", "/speech/indextts/voices", nil)
	if response.Code != 200 || !strings.Contains(response.Body.String(), "vivian") {
		t.Fatal(response.Body.String())
	}
	response = request(t, app, "POST", "/speech/synthesize", map[string]string{"text": "你好"})
	if response.Code != 200 || response.Header().Get("Content-Type") != "audio/wav" || requestedVoice != "vivian" {
		t.Fatalf("global synthesis: %d %s, voice %s", response.Code, response.Body.String(), requestedVoice)
	}
	characters := decode[[]model.Character](t, request(t, app, "GET", "/characters", nil))
	character := characters[0]
	character.Speech = &model.CharacterSpeech{Mode: "indextts", Voice: "voice_02"}
	response = request(t, app, "PUT", "/characters/"+character.ID, character)
	if response.Code != 200 {
		t.Fatal(response.Body.String())
	}
	response = request(t, app, "POST", "/speech/synthesize", map[string]string{"text": "角色朗读", "character_id": character.ID})
	if response.Code != 200 || requestedVoice != "voice_02" {
		t.Fatal(response.Body.String(), requestedVoice)
	}
	response = request(t, app, "DELETE", "/speech/indextts/voices/voice_02", nil)
	if response.Code != 200 || deletedVoice != "voice_02" || !strings.Contains(response.Body.String(), `"deleted":true`) {
		t.Fatalf("clone voice deletion: %d %s", response.Code, response.Body.String())
	}
	response = request(t, app, "POST", "/speech/indextts/stop", nil)
	if response.Code != 409 {
		t.Fatalf("external service stop returned %d", response.Code)
	}
	value.BaseURL = "https://example.com"
	response = request(t, app, "PUT", "/speech/indextts", map[string]any{"config": value})
	if response.Code != 400 {
		t.Fatalf("non-local URL returned %d", response.Code)
	}
}

func TestIndexTTSRejectsInvalidAudio(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"message":"invalid audio"}`))
	}))
	defer upstream.Close()
	app := newApp(t)
	value := config.DefaultIndexTTS()
	value.BaseURL = upstream.URL
	response := request(t, app, "PUT", "/speech/indextts", map[string]any{"config": value})
	if response.Code != 200 {
		t.Fatal(response.Body.String())
	}
	response = request(t, app, "POST", "/speech/indextts/synthesize", map[string]string{"text": "你好"})
	if response.Code != 502 {
		t.Fatalf("invalid audio returned %d", response.Code)
	}
}
