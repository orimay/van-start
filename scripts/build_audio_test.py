"""Run: .venv/bin/python -I scripts/build_audio_test.py"""
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location('build_audio', Path(__file__).resolve().parent / 'build-audio.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

fails = 0


def check(name, got, want):
    global fails
    if got != want:
        fails += 1
        print(f'FAIL {name}: {got!r} != {want!r}')


check('equal forms are read with a pause between', m.spoken('de aardappelen / de aardappels'), 'de aardappelen, de aardappels')
check('a gloss in brackets is not read', m.spoken('een (a)'), 'een')

print('ok' if not fails else f'{fails} failed')
raise SystemExit(1 if fails else 0)
