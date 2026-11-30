import type { ComponentProps, ComponentType } from 'react';
import type { useHandsFree } from '../circuit/useHandsFree';
import type { Destination } from './routes';

export type LabId = Exclude<Destination, 'lobby'>;
export type LabCommand = (text: string) => void;
export type LabLinkProps = Omit<ComponentProps<'a'>, 'href' | 'onClick'> & { to: Destination };
export type LabControls = {
  routeCommand: (text: string) => boolean;
  registerLabCommand: (handler: LabCommand) => () => void;
  wake: ReturnType<typeof useHandsFree>;
};
export type LabPageProps = {
  navigation: LabControls;
  Link: ComponentType<LabLinkProps>;
};
export type LabModule = { default: ComponentType<LabPageProps> };
export type LabLoaders = Record<LabId, () => Promise<LabModule>>;
