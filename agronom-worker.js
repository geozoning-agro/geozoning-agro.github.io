// The model runs in a dedicated worker so inference leaves the map interactive.
let generate;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const { env, pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      generate = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', {
        dtype: 'q4', device: 'wasm',
        progress_callback(info) {
          if (info.status === 'progress' && info.total > 10000000) {
            self.postMessage({ type: 'progress', percent: Math.floor(info.progress) });
          }
        }
      });
      self.postMessage({ type: 'ready' });
      return;
    }
    const result = await generate(data.messages, { max_new_tokens: 220, do_sample: false, return_full_text: false });
    const output = result[0].generated_text;
    const answer = typeof output === 'string' ? output : output.at(-1)?.content;
    if (!answer?.trim()) throw Error('Empty answer');
    self.postMessage({ type: 'answer', answer: answer.trim() });
  } catch {
    self.postMessage({ type: 'error' });
  }
};
