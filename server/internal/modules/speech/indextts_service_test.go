package speech

import (
	"strings"
	"testing"
)

func TestIndexServerEnvironmentUsesQwenVariables(t *testing.T) {
	environment := []string{
		"PATH=C:\\Python",
		"INDEXTTS_HOST=0.0.0.0",
		"INDEXTTS_PORT=8000",
		"QWEN3_TTS_HOST=0.0.0.0",
		"QWEN3_TTS_PORT=8001",
		"PYTHONIOENCODING=ascii",
	}
	result := indexServerEnvironment(environment, "127.0.0.1", "8010")
	joined := strings.Join(result, "\n")
	for _, expected := range []string{
		"PATH=C:\\Python",
		"QWEN3_TTS_HOST=127.0.0.1",
		"QWEN3_TTS_PORT=8010",
		"PYTHONIOENCODING=utf-8",
	} {
		if !strings.Contains(joined, expected) {
			t.Errorf("environment does not contain %q: %v", expected, result)
		}
	}
	for _, unexpected := range []string{"INDEXTTS_HOST=", "INDEXTTS_PORT=", "QWEN3_TTS_HOST=0.0.0.0", "QWEN3_TTS_PORT=8001", "PYTHONIOENCODING=ascii"} {
		if strings.Contains(joined, unexpected) {
			t.Errorf("environment contains stale setting %q: %v", unexpected, result)
		}
	}
}
