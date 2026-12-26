//! Opus for the audio engine: symphonia reads the Ogg container (and trims the encoder's
//! pre-skip for gapless playback), the pure-Rust `opus-decoder` turns the packets into audio.
//! Before this, OPUS files went to the WebView's player, without the EQ, crossfade or
//! exclusive mode.

use opus_decoder::OpusDecoder;
use symphonia::core::audio::{AsAudioBufferRef, AudioBuffer, AudioBufferRef, Signal, SignalSpec};
use symphonia::core::codecs::{CodecDescriptor, CodecParameters, Decoder, DecoderOptions, FinalizeResult, CODEC_TYPE_OPUS};
use symphonia::core::errors::{decode_error, unsupported_error, Result};
use symphonia::core::formats::Packet;
use symphonia::core::support_codec;

/// The longest Opus packet: 120 ms at 48 kHz
const MAX_FRAMES: usize = 5760;

pub struct OpusSym {
    params: CodecParameters,
    dec: OpusDecoder,
    channels: usize,
    /// The header's output gain, as a factor
    gain: f32,
    pcm: Vec<f32>,
    buf: AudioBuffer<f32>,
}

impl Decoder for OpusSym {
    fn try_new(params: &CodecParameters, _: &DecoderOptions) -> Result<Self> {
        if params.codec != CODEC_TYPE_OPUS {
            return unsupported_error("opus: invalid codec type");
        }
        let Some(ch) = params.channels else { return unsupported_error("opus: no channel layout") };
        let channels = ch.count();
        // Surround Opus (several streams) stays with the WebView's player
        if !(1..=2).contains(&channels) {
            return unsupported_error("opus: only mono and stereo");
        }
        // OpusHead: the output gain (Q7.8 dB) is at bytes 16–17
        let gain = params
            .extra_data
            .as_deref()
            .filter(|h| h.len() >= 18 && h.starts_with(b"OpusHead"))
            .map(|h| i16::from_le_bytes([h[16], h[17]]) as f32 / 256.0)
            .map(|db| 10f32.powf(db / 20.0))
            .unwrap_or(1.0);
        let dec = match OpusDecoder::new(48_000, channels) {
            Ok(d) => d,
            Err(_) => return unsupported_error("opus: couldn't start the decoder"),
        };
        Ok(OpusSym { params: params.clone(), dec, channels, gain, pcm: vec![0.0; MAX_FRAMES * channels], buf: AudioBuffer::new(MAX_FRAMES as u64, SignalSpec::new(48_000, ch)) })
    }

    fn reset(&mut self) {
        self.dec.reset();
    }

    fn supported_codecs() -> &'static [CodecDescriptor] {
        &[support_codec!(CODEC_TYPE_OPUS, "opus", "Opus")]
    }

    fn codec_params(&self) -> &CodecParameters {
        &self.params
    }

    fn decode(&mut self, packet: &Packet) -> Result<AudioBufferRef<'_>> {
        self.buf.clear();
        let n = match self.dec.decode_float(packet.buf(), &mut self.pcm, false) {
            Ok(n) => n.min(MAX_FRAMES),
            Err(_) => return decode_error("opus: invalid packet"),
        };
        self.buf.render_reserved(Some(n));
        for c in 0..self.channels {
            let out = self.buf.chan_mut(c);
            for (i, s) in out.iter_mut().enumerate().take(n) {
                *s = self.pcm[i * self.channels + c] * self.gain;
            }
        }
        // Gapless: the encoder's pre-skip at the start, the padding at the end
        self.buf.trim(packet.trim_start() as usize, packet.trim_end() as usize);
        Ok(self.buf.as_audio_buffer_ref())
    }

    fn finalize(&mut self) -> FinalizeResult {
        Default::default()
    }

    fn last_decoded(&self) -> AudioBufferRef<'_> {
        self.buf.as_audio_buffer_ref()
    }
}

/// symphonia's codecs plus Opus
pub fn codecs() -> &'static symphonia::core::codecs::CodecRegistry {
    static REG: std::sync::OnceLock<symphonia::core::codecs::CodecRegistry> = std::sync::OnceLock::new();
    REG.get_or_init(|| {
        let mut r = symphonia::core::codecs::CodecRegistry::new();
        symphonia::default::register_enabled_codecs(&mut r);
        r.register_all::<OpusSym>();
        r
    })
}
