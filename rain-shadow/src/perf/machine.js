// What the browser will say about the machine it runs on, for the report of the speed test.
// Every question can be refused, so every answer is optional.

const SOFTWARE = /swiftshader|llvmpipe|lavapipe|software|basic render/i;

/** Fills `out`. Asked before the run, because some answers take a moment. */
export async function meetMachine(renderer, out) {
  const info = renderer.backend.device?.adapterInfo ?? (await navigator.gpu?.requestAdapter())?.info ?? {};
  out.webgpu = [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' ');
  out.software = Boolean(info.isFallbackAdapter) || SOFTWARE.test(out.webgpu);

  out.browser = navigator.userAgent;
  const agent = navigator.userAgentData;
  if (agent) {
    const more = await agent.getHighEntropyValues(['fullVersionList', 'platformVersion', 'architecture']).catch(() => ({}));
    const list = (more.fullVersionList ?? agent.brands).filter((b) => !/not.a.brand/i.test(b.brand));
    const own = list.find((b) => b.brand !== 'Chromium') ?? list[0];
    const words = own && [own.brand, own.version, 'on', agent.platform, more.platformVersion, more.architecture];
    if (own) out.browser = words.filter(Boolean).join(' ');
  }

  // On a nearly empty battery Chrome shows 30 pictures a second, whatever the game does.
  const battery = await navigator.getBattery?.().catch(() => null);
  if (battery) out.power = `${battery.charging ? 'plugged in' : 'on battery'}, ${Math.round(battery.level * 100)}% full`;
  out.threads = navigator.hardwareConcurrency;
}

/**
 * WebGPU keeps the name of the graphics chip to itself. The browser's older graphics interface still
 * tells, and "Pro" or "Max" is what the table on p.21 goes by. Nothing is drawn with it.
 */
export function askChipName(out) {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    out.webgl = gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    out.webgl = '';
  }
  // "ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)"
  out.chip = /Renderer: ([^,)]+)/.exec(out.webgl)?.[1] ?? '';
  if (SOFTWARE.test(out.webgl)) out.software = true;
}
