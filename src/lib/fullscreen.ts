export function isFullscreen(): boolean {
  return !!document.fullscreenElement;
}

export function fullscreenSupported(): boolean {
  return !!document.documentElement.requestFullscreen;
}

export async function toggleFullscreen(): Promise<boolean> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    if (!document.documentElement.requestFullscreen) throw new Error('unsupported');
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    return true;
  } catch {
    throw new Error('fullscreen-unavailable');
  }
}
