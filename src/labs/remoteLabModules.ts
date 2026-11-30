import type { LabId, LabLoaders, LabModule } from './contract';
import { labPaths } from './routes';

function loadStyles(href: string) {
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      reject(new Error('Lab styles are unavailable.'));
    };
    document.head.append(link);
  });
}

function remoteLab(id: LabId) {
  const path = `${labPaths[id]}module/`;
  let load: Promise<LabModule> | undefined;
  let attempt = 0;

  return () => {
    if (load) return load;
    const moduleUrl = `${path}lab.js${attempt ? `?retry=${attempt}` : ''}`;
    load = loadStyles(`${path}lab.css`).then(async () => {
      const lab: LabModule = await import(/* @vite-ignore */ moduleUrl);
      if (typeof lab.default !== 'function') throw new Error('The lab entry is unavailable.');
      return lab;
    }).catch((error: unknown) => {
      attempt += 1;
      load = undefined;
      throw error;
    });
    return load;
  };
}

export const labModules: LabLoaders = {
  circuit: remoteLab('circuit'),
  chemistry: remoteLab('chemistry'),
  physics: remoteLab('physics'),
  junior: remoteLab('junior'),
};
