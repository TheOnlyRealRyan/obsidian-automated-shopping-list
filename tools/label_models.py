"""Makes docs/label/det.onnx and rec.onnx, the models that read a nutrition label, from the ones inside the RapidOCR package.

Only needed for a new version of the models:
  pip install onnx numpy
  pip download rapidocr==3.10.1 --no-deps -d wheel   (a wheel is a zip; unpack rapidocr/models from it)
  python tools/label_models.py wheel/rapidocr/models
Afterwards CHARS in docs/label/reader.js must match the letters that are printed, and FILES in docs/labelscan.js the new files."""
import pathlib, sys
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

models, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent.parent / 'docs/label'
LATIN = set(map(chr, range(32, 127))) | set('µμ°±½¼¾≤≥–—’‘“”•™®©€£ÀÁÂÃÄÅÆÇÈÉÊËÍÎÏÑÓÔÕÖØÚÛÜàáâãäåæçèéêëíîïñóôõöøœùúûüßý')


def save(model, name):  # weights in 16 bits, made 32 again when the model is loaded: half the download, the same reading
    del model.metadata_props[:], model.graph.value_info[:]
    casts = []
    for t in list(model.graph.initializer):
        if t.data_type == TensorProto.FLOAT and np.prod(t.dims) > 256:
            half = numpy_helper.from_array(numpy_helper.to_array(t).astype(np.float16), t.name + '_h')
            model.graph.initializer.remove(t)
            model.graph.initializer.append(half)
            casts.append(helper.make_node('Cast', [half.name], [t.name], to=TensorProto.FLOAT))
    for i, node in enumerate(casts):
        model.graph.node.insert(i, node)
    onnx.checker.check_model(model)
    onnx.save(model, out / name)


save(onnx.load(models / 'PP-OCRv6_det_small.onnx'), 'det.onnx')
rec = onnx.load(models / 'PP-OCRv6_rec_small.onnx')
chars = [''] + next(p.value for p in rec.metadata_props if p.key == 'character').split('\n') + [' ']  # 0 is "no letter"
keep = [i for i, c in enumerate(chars) if i == 0 or c in LATIN]
for t in rec.graph.initializer:
    if t.name in ('linear_8.w_0', 'linear_8.b_0'):
        t.CopyFrom(numpy_helper.from_array(np.ascontiguousarray(numpy_helper.to_array(t)[..., keep]), t.name))
rec.graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(keep)
save(rec, 'rec.onnx')
print(''.join(chars[i] for i in keep[1:]))
