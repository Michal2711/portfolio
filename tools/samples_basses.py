"""Prepares the three old bass recordings from MusicSamplesGenerator for the page.

python tools/samples_basses.py PATH/MusicSamplesGenerator

Needs numpy, librosa, Pillow and ffmpeg.
"""
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
from PIL import Image

FOLDER = Path(__file__).parent.parent / 'src/projects/samples/basses'
SOUNDS = {
    'pgan': 'PGAN_bass_sample_low_quality.wav',
    'wgan': 'WPGAN_bass_sample.wav',
    'wgan-gp': 'WPGAN-GP_bass_sample_clear1.wav',
}
BANDS, FRAMES, RANGE = 48, 96, 70  # RANGE in decibels


def picture(path: Path) -> np.ndarray:
    """A mel spectrogram from 0 to 1, low bands first. Every column is 1/24 s."""
    wave, rate = librosa.load(path, sr=16000)
    wave = librosa.util.fix_length(wave, size=4 * rate)
    mel = librosa.feature.melspectrogram(y=wave, sr=rate, n_fft=2048, hop_length=4 * rate // FRAMES, n_mels=BANDS)
    return 1 + librosa.power_to_db(mel[:, :FRAMES], ref=np.max, top_db=RANGE) / RANGE


def main() -> None:
    recordings = Path(sys.argv[1]) / 'models/generated_samples'
    FOLDER.mkdir(exist_ok=True)
    sheet = np.concatenate([picture(recordings / name) for name in SOUNDS.values()])
    Image.fromarray((sheet * 255).round().astype(np.uint8)).save(FOLDER / 'pictures.webp', lossless=True)
    for name, file in SOUNDS.items():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', recordings / file, '-ac', '1', '-b:a', '128k',
                        FOLDER / f'{name}.m4a'], check=True)


if __name__ == '__main__':
    main()
