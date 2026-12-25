# Models of the bill reader

From PaddleOCR (PaddlePaddle), under the Apache License 2.0.

- `find-text.tar`: `PP-OCRv6_tiny_det_onnx`, unchanged. Finds where the text is.
- `read-text.tar`: `PP-OCRv6_small_rec_onnx`, made smaller by us with
  `quantize_dynamic` of ONNX Runtime (MatMul and Gemm weights as QUInt8).
