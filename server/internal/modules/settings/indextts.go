package settings

import (
	"encoding/json"
	"server/internal/config"
)

// SaveIndexTTS 只更新工作台字段，避免覆盖其它页面刚保存的模型和语音设置。
func (s *Service) SaveIndexTTS(value config.IndexTTS, useDefault *bool) error {
	if err := value.Validate(); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	current, err := s.load()
	if err != nil {
		return err
	}
	current.Speech.IndexTTS = &value
	if useDefault != nil {
		current.Speech.TTSProvider = ""
		if *useDefault {
			current.Speech.TTSProvider = "indextts"
			if current.Speech.Mode == "off" {
				current.Speech.Mode = "browser"
			}
		}
	}
	data, err := json.Marshal(current)
	if err != nil {
		return err
	}
	return s.db.Save(&Record{ID: 1, Value: string(data)}).Error
}
