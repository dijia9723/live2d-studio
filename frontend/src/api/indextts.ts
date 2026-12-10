import { http } from './client'
import type { IndexTTSConfig, IndexTTSStatus, IndexTTSVoice } from '../types/api'

export const indexTTSAPI = {
  status: async (signal?: AbortSignal): Promise<IndexTTSStatus> =>
    (await http.get('/speech/indextts', { signal })).data.data,
  save: async (config: IndexTTSConfig, default_tts?: boolean): Promise<IndexTTSStatus> =>
    (await http.put('/speech/indextts', { config, default_tts })).data.data,
  directory: async (): Promise<string> =>
    (await http.post('/speech/indextts/directory', {}, { timeout: 0 })).data.data.directory,
  start: async (): Promise<IndexTTSStatus> => (await http.post('/speech/indextts/start')).data.data,
  stop: async (): Promise<IndexTTSStatus> => (await http.post('/speech/indextts/stop')).data.data,
  voices: async (signal?: AbortSignal): Promise<IndexTTSVoice[]> =>
    (await http.get('/speech/indextts/voices', { signal })).data.data,
  upload: async (file: File, name: string): Promise<IndexTTSVoice> => {
    const form = new FormData()
    form.append('audio', file)
    form.append('name', name)
    return (await http.post('/speech/indextts/voices', form)).data.data
  },
  deleteVoice: async (id: string): Promise<{ id: string; deleted: boolean }> =>
    (await http.delete(`/speech/indextts/voices/${encodeURIComponent(id)}`)).data.data,
  synthesize: async (text: string, voice: string, signal: AbortSignal): Promise<Blob> =>
    (
      await http.post(
        '/speech/indextts/synthesize',
        { text, voice },
        { signal, responseType: 'blob', timeout: 180000 },
      )
    ).data,
}
