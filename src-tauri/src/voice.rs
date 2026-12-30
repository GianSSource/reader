use super::*;
use std::sync::mpsc::{channel, Sender};
use windows::{
    core::BSTR,
    Win32::{
        Media::Speech::{ISpeechVoice, SpVoice, SpeechVoiceSpeakFlags},
        System::Com::*,
    },
};
type Answer = Result<Vec<String>>;
pub struct Speaker(Sender<(String, String, i32, i32, Sender<Answer>)>);
pub fn speaker() -> Speaker {
    let (tx, rx) = channel::<(String, String, i32, i32, Sender<Answer>)>();
    std::thread::spawn(move || unsafe {
        if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
            return;
        }
        let engine: windows::core::Result<ISpeechVoice> =
            CoCreateInstance(&SpVoice, None, CLSCTX_INPROC_SERVER);
        let default_voice = engine.as_ref().ok().and_then(|v| v.Voice().ok());
        let mut paused = false;
        while let Ok((op, text, idx, rate, reply)) = rx.recv() {
            let answer = (|| -> Answer {
                let v = engine.as_ref().map_err(err)?;
                match op.as_str() {
                    "pause" if !paused => {
                        v.Pause().map_err(err)?;
                        paused = true
                    }
                    "resume" if paused => {
                        v.Resume().map_err(err)?;
                        paused = false
                    }
                    "stop" | "speak" => {
                        if paused {
                            v.Resume().map_err(err)?;
                            paused = false
                        }
                        v.Speak(&BSTR::new(), SpeechVoiceSpeakFlags(19))
                            .map_err(err)?;
                        if op == "speak" {
                            let voices = v.GetVoices(&BSTR::new(), &BSTR::new()).map_err(err)?;
                            if idx >= 0 {
                                let token = voices.Item(idx).map_err(err)?;
                                v.putref_Voice(&token).map_err(err)?;
                            } else if let Some(token) = &default_voice {
                                v.putref_Voice(token).map_err(err)?;
                            }
                            v.SetRate(rate.clamp(-6, 6)).map_err(err)?;
                            v.Speak(&BSTR::from(text.as_str()), SpeechVoiceSpeakFlags(19))
                                .map_err(err)?;
                        }
                    }
                    "list" => {
                        let voices = v.GetVoices(&BSTR::new(), &BSTR::new()).map_err(err)?;
                        return (0..voices.Count().map_err(err)?)
                            .map(|i| {
                                voices
                                    .Item(i)
                                    .and_then(|item| item.GetDescription(0))
                                    .map(|name| name.to_string())
                                    .map_err(err)
                            })
                            .collect();
                    }
                    _ => {}
                }
                Ok(vec![])
            })();
            let _ = reply.send(answer);
        }
        drop(engine);
        CoUninitialize()
    });
    Speaker(tx)
}
#[tauri::command]
pub async fn speech(
    state: State<'_, std::sync::OnceLock<Speaker>>,
    op: String,
    text: String,
    idx: i32,
    rate: i32,
) -> Answer {
    let (tx, rx) = channel();
    if op == "stop" && state.get().is_none() {
        return Ok(Vec::new());
    }
    state.get_or_init(speaker).0.send((op, text, idx, rate, tx)).map_err(err)?;
    tauri::async_runtime::spawn_blocking(move || rx.recv().map_err(err)?)
        .await
        .map_err(err)?
}
#[test]
fn installed_voices() {
    let speaker = speaker();
    let (tx, rx) = channel();
    speaker
        .0
        .send(("list".into(), String::new(), -1, 0, tx))
        .unwrap();
    let voices = rx.recv().unwrap().unwrap();
    println!("{voices:?}");
    assert!(!voices.is_empty());
    let (tx, rx) = channel();
    speaker
        .0
        .send(("stop".into(), String::new(), -1, 0, tx))
        .unwrap();
    rx.recv().unwrap().unwrap();
}
