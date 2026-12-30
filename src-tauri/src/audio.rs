// Sample processing for the microphone stream. No dependencies, so the chunk-boundary
// behaviour is easy to test.

// Each output sample averages the input window it covers, which also low-passes enough
// to avoid aliasing when going from 44.1/48 kHz down to 16 kHz. Windows can span two
// chunks, so unfinished input is kept for the next push.
pub struct Resampler {
    from: u64,
    to: u64,
    pending: Vec<f32>,
    // Index in the whole input of pending[0], and in the whole output of the next sample
    pending_start: u64,
    next_out: u64,
}

impl Resampler {
    pub fn new(from: u32, to: u32) -> Self {
        Self {
            from: from as u64,
            to: to as u64,
            pending: Vec::new(),
            pending_start: 0,
            next_out: 0,
        }
    }

    pub fn push(&mut self, input: &[f32]) -> Vec<f32> {
        self.pending.extend_from_slice(input);
        let available = self.pending_start + self.pending.len() as u64;
        let mut output = Vec::new();
        loop {
            let start = self.next_out * self.from / self.to;
            // At least one sample, for microphones slower than the output rate
            let end = ((self.next_out + 1) * self.from / self.to).max(start + 1);
            if end > available {
                let used = (start.min(available) - self.pending_start) as usize;
                self.pending.drain(..used);
                self.pending_start += used as u64;
                return output;
            }
            let window =
                &self.pending[(start - self.pending_start) as usize..(end - self.pending_start) as usize];
            output.push(window.iter().sum::<f32>() / window.len() as f32);
            self.next_out += 1;
        }
    }
}

// 50 ms at 16 kHz, so about 20 readings per second
const LEVEL_WINDOW: usize = 800;

// Turns samples into a loudness reading per window
#[derive(Default)]
pub struct LevelMeter {
    sum_of_squares: f32,
    count: usize,
}

impl LevelMeter {
    pub fn push(&mut self, samples: &[f32], mut on_level: impl FnMut(f32)) {
        for s in samples {
            self.sum_of_squares += s * s;
            self.count += 1;
            if self.count == LEVEL_WINDOW {
                on_level(loudness((self.sum_of_squares / LEVEL_WINDOW as f32).sqrt()));
                *self = Self::default();
            }
        }
    }
}

// Speech is roughly -45 to -15 dBFS, so a linear scale would barely move the meter:
// map -60..-10 dB to 0..1 instead
fn loudness(rms: f32) -> f32 {
    ((20.0 * rms.log10() + 60.0) / 50.0).clamp(0.0, 1.0)
}

// 16-bit little-endian PCM
pub fn pcm16(samples: &[f32]) -> Vec<u8> {
    samples
        .iter()
        .flat_map(|s| ((s.clamp(-1.0, 1.0) * i16::MAX as f32) as i16).to_le_bytes())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resample_48k_to_16k_averages_windows() {
        let input: Vec<f32> = (0..9).map(|i| i as f32).collect();
        assert_eq!(Resampler::new(48_000, 16_000).push(&input), vec![1.0, 4.0, 7.0]);
    }

    #[test]
    fn resample_44_1k_keeps_duration() {
        let out = Resampler::new(44_100, 16_000).push(&vec![0.5; 44_100]);
        assert_eq!(out.len(), 16_000);
        assert!(out.iter().all(|s| (*s - 0.5).abs() < 1e-6));
    }

    #[test]
    fn resample_does_not_depend_on_chunk_boundaries() {
        let input: Vec<f32> = (0..10_000).map(|i| (i as f32 * 0.05).sin()).collect();
        for rate in [8_000, 16_000, 44_100, 48_000] {
            let whole = Resampler::new(rate, 16_000).push(&input);
            for size in [1, 7, 512, 4_801] {
                let mut resampler = Resampler::new(rate, 16_000);
                let chunked: Vec<f32> = input.chunks(size).flat_map(|c| resampler.push(c)).collect();
                assert_eq!(chunked, whole, "rate {rate}, chunk size {size}");
            }
        }
    }

    #[test]
    fn resample_keeps_only_unfinished_input() {
        let mut resampler = Resampler::new(48_000, 16_000);
        for _ in 0..100 {
            resampler.push(&[0.0; 512]);
        }
        assert!(resampler.pending.len() < 3);
    }

    #[test]
    fn level_reads_20_times_a_second_within_range() {
        let mut levels = Vec::new();
        let mut meter = LevelMeter::default();
        for chunk in [vec![0.0; 800], vec![0.05; 8_000], vec![1.0; 7_200]] {
            meter.push(&chunk, |level| levels.push(level));
        }
        assert_eq!(levels.len(), 20);
        assert_eq!(levels[0], 0.0);
        assert!(levels[5] > 0.5 && levels[5] < 0.8, "{}", levels[5]);
        assert_eq!(levels[19], 1.0);
    }

    #[test]
    fn pcm16_clamps_and_is_little_endian() {
        assert_eq!(pcm16(&[0.0, 1.0, -2.0]), vec![0, 0, 0xff, 0x7f, 0x01, 0x80]);
    }
}
