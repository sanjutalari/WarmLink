import { pipeline, env } from "@huggingface/transformers";
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
env.backends.onnx.wasm.wasmPaths =
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/";
let pipe;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") {
      let last = 0;
      pipe = await pipeline(
        "text-generation",
        "onnx-community/Qwen2.5-0.5B-Instruct",
        {
          revision: "22942cb7d7ba4cc81bb4673549ca4d4614469b5e",
          device: "wasm",
          dtype: "q4",
          progress_callback: (e) => {
            if (
              e.loaded &&
              e.file.includes(".onnx") &&
              Date.now() - last > 450
            ) {
              last = Date.now();
              self.postMessage({ progress: Math.round(e.loaded / 1048576) });
            }
          },
        },
      );
      self.postMessage({ ready: true });
      return;
    }
    const result = await pipe(data.messages, {
      max_new_tokens: 95,
      do_sample: false,
      return_full_text: false,
      repetition_penalty: 1.08,
    });
    const raw = result[0].generated_text;
    self.postMessage({
      text: typeof raw === "string" ? raw : raw.at(-1).content,
    });
  } catch (e) {
    console.warn("Guide model", String(e.message).slice(0, 130));
    self.postMessage({ error: true });
  }
};
