"""Turns the generator from MusicSamplesGenerator into files for the page: the network as
ONNX, a few ready pictures for the home page, the output of every layer of the network
and a list of keys that are in tune.

python tools/samples_model.py PATH/MusicSamplesGenerator [PATH/WPGAN-GP-nsynth.pt]

Needs torch, numpy, onnx, librosa and Pillow. Run it again after more training: the page takes the new
model without any other changes.
"""
import json
import sys
from pathlib import Path

import librosa
import numpy as np
import onnx
import torch
import torch.nn as nn
import torch.nn.functional as F
from onnx import TensorProto, helper, numpy_helper
from PIL import Image

FOLDER = Path(__file__).parent.parent / 'src/projects/samples'
OUTPUT = FOLDER / 'model.onnx'
LATENT, LOWEST, KEYS = 256, 24, 61
TRIES = 4
# Instrument and key of every ready picture, a short tune for the home page.
TUNE = [(2, 60), (3, 64), (4, 67), (8, 72), (3, 71), (2, 67), (4, 64), (8, 60)]


def as_conv(layer: nn.ConvTranspose2d) -> nn.Conv2d:
    """The same layer as an ordinary convolution, which browsers compute faster."""
    size, padding = layer.kernel_size[0], layer.padding[0]
    conv = nn.Conv2d(layer.in_channels, layer.out_channels, size, padding=size - 1 - padding)
    conv.weight.data = layer.weight.data.transpose(0, 1).flip(2, 3).clone()
    conv.bias.data = layer.bias.data.clone()
    return conv


class WebGenerator(nn.Module):
    def __init__(self, generator: nn.Module) -> None:
        super().__init__()
        first, *rest = generator.base_block[0]
        self.shape = (first.out_channels, *first.kernel_size)
        self.first = nn.Linear(first.in_channels, int(np.prod(self.shape)))
        self.first.weight.data = first.weight.data.flatten(1).T.clone()
        self.first.bias.data = first.bias.data.repeat_interleave(first.kernel_size[0] * first.kernel_size[1])
        convert = lambda layers: nn.Sequential(*[as_conv(x) if isinstance(x, nn.ConvTranspose2d) else x for x in layers])
        self.base = convert(rest)
        self.blocks = nn.ModuleList(convert(block[0]) for block in generator.blocks)
        self.image = as_conv(generator.blocks[-1][1][0])

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.base(self.first(x).view(1, *self.shape))
        for block in self.blocks:
            x = block(F.interpolate(x, scale_factor=2.0, mode='nearest'))
        return self.image(x)[0, 0]


def halve(model: onnx.ModelProto) -> None:
    """Stores the weights with 16 bits. The browser turns them back into 32 bits when it loads them."""
    casts = []
    for tensor in model.graph.initializer:
        values = numpy_helper.to_array(tensor)
        if values.dtype != np.float32 or values.size < 256:
            continue
        name = tensor.name
        tensor.CopyFrom(numpy_helper.from_array(values.astype(np.float16), f'{name}_16'))
        casts.append(helper.make_node('Cast', [f'{name}_16'], [name], to=TensorProto.FLOAT))
    nodes = list(model.graph.node)
    del model.graph.node[:]
    model.graph.node.extend(casts + nodes)


def picture(web: nn.Module, instrument: int, key: int, seed: int) -> np.ndarray:
    x = torch.zeros(1, web.first.in_features)
    x[:, :LATENT] = torch.randn(1, LATENT, generator=torch.Generator().manual_seed(seed))
    x[0, LATENT + instrument] = 1
    x[0, web.first.in_features - KEYS + key - LOWEST] = 1
    with torch.no_grad():
        return web(x).clamp(-1, 1).numpy()


def layers(generator: nn.Module, instrument: int, key: int = 60) -> np.ndarray:
    """What every layer of the network paints for one sound, from 0 to 1, side by side.

    Only the last layer was trained to the end, so the older ones have another brightness.
    A straight line fitted to the finished picture brings them to its scale, and then every
    picture is stretched so that its loudest point is as bright as in the finished one. The two largest
    pictures are too dense for the page, so the strongest of the neighbouring points stay.
    """
    x = torch.zeros(1, generator.latent_dim + generator.feature_size)
    x[:, :LATENT] = torch.randn(1, LATENT, generator=torch.Generator().manual_seed(0))
    x[0, LATENT + instrument] = 1
    x[0, x.shape[1] - KEYS + key - LOWEST] = 1
    with torch.no_grad():
        hidden = generator.base_block[0](x[..., None, None])
        pictures = [generator.base_block[1](hidden)]
        for block in generator.blocks:
            hidden = block[0](F.interpolate(hidden, scale_factor=2, mode='nearest'))
            pictures.append(block[1](hidden))
    final = pictures[-1]
    sheet = []
    for image in pictures:
        goal = F.interpolate(final, size=image.shape[-2:], mode='area').flatten().numpy()
        slope, shift = np.polyfit(image.flatten().numpy(), goal, 1)
        image = F.adaptive_max_pool2d(image * float(slope) + float(shift), [min(64, n) for n in image.shape[-2:]])
        image = ((image[0, 0].clamp(-1, 1) + 1) / 2).numpy()
        image *= (final.max().clamp(max=1).item() + 1) / 2 / image.max()
        sheet.append(np.pad(image, ((0, 64 - image.shape[0]), (0, 0))))
    return np.concatenate(sheet, axis=1)


def save(image: np.ndarray, name: str, **options: object) -> None:
    Image.fromarray((image * 255).round().astype(np.uint8)).save(FOLDER / name, **options)


def heard_key(image: np.ndarray) -> int:
    """The key whose overtones fit the picture best."""
    rows = image[:, 8:60].mean(axis=1)
    centers = librosa.mel_frequencies(n_mels=len(rows) + 2, fmax=8000)[1:-1]
    level = lambda hz: np.interp(hz, centers, rows)
    scores = []
    for key in range(LOWEST, LOWEST + KEYS):
        base = librosa.midi_to_hz(key)
        overtones = np.arange(1, 9)[np.arange(1, 9) * base < 7000]
        weights = 0.8 ** overtones
        contrast = level(overtones * base) - (level((overtones - 0.5) * base) + level((overtones + 0.5) * base)) / 2
        scores.append((weights * contrast).sum() / weights.sum())
    return LOWEST + int(np.argmax(scores))


def main() -> None:
    repository = Path(sys.argv[1])
    path = sys.argv[2] if len(sys.argv) > 2 else repository / 'models/saved_models/WPGAN/WPGAN-GP-nsynth.pt'
    sys.path.insert(0, str(repository / 'src'))
    generator = torch.load(path, map_location='cpu', weights_only=False)['generator'].eval()
    generator.alpha = 1
    web = WebGenerator(generator).eval()

    x = torch.randn(1, web.first.in_features)
    with torch.no_grad():
        difference = (web(x) - generator(x[..., None, None])[0, 0]).abs().max().item()
    if difference > 1e-3:
        raise SystemExit(f'The converted model gives other results (difference {difference:.4f})')

    torch.onnx.export(web, (x,), str(OUTPUT), input_names=['input'], output_names=['spectrogram'],
                      opset_version=17, dynamo=False)
    model = onnx.load(str(OUTPUT))
    halve(model)
    onnx.checker.check_model(model)
    onnx.save(model, str(OUTPUT))

    instruments = web.first.in_features - LATENT - KEYS
    # '1' for keys that are in tune in most of the tries, from the lowest key up
    in_tune = [''.join(
        str(int(sum(heard_key(picture(web, i, key, seed)) == key for seed in range(TRIES)) * 2 > TRIES))
        for key in range(LOWEST, LOWEST + KEYS)) for i in range(instruments)]
    (FOLDER / 'tuning.json').write_text(json.dumps({'lowest': LOWEST, 'inTune': in_tune}, indent=2) + '\n')
    sheet = np.concatenate([picture(web, i, key, 0) for i, key in TUNE])
    save((sheet + 1) / 2, 'tune.webp', quality=88)
    save(np.concatenate([layers(generator, i) for i in range(instruments)]), 'layers.webp', lossless=True)
    print(f'Saved {OUTPUT} ({OUTPUT.stat().st_size / 1e6:.1f} MB)')


if __name__ == '__main__':
    main()
