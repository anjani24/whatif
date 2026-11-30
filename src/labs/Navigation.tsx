import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useHandsFree } from '../circuit/useHandsFree';
import { afterWakePhrase } from '../circuit/wakePhrase';
import { currentLab, labPaths, spokenDestination, type Destination } from './routes';
import type { LabCommand, LabControls, LabLinkProps } from './contract';

type Navigation = LabControls & {
  destination: Destination;
  navigate: (destination: Destination) => void;
  voiceMessage: string;
};

const NavigationContext = createContext<Navigation | null>(null);
const labNames: Record<Destination, string> = {
  lobby: 'the lab lobby', circuit: 'Circuit Bench', chemistry: 'Chemistry Lab', physics: 'Physics Lab', junior: 'Kids Lab',
};

export function LabNavigation({ children }: { children: ReactNode }) {
  const [destination, setDestination] = useState(() => currentLab(location.pathname, location.hash));
  const [voiceMessage, setVoiceMessage] = useState('');
  const labCommand = useRef<LabCommand | null>(null);

  const navigate = useCallback((next: Destination) => {
    const path = labPaths[next];
    if (location.pathname !== path || location.hash) history.pushState(null, '', path);
    setDestination(next);
    setVoiceMessage('');
  }, []);

  useEffect(() => {
    const sync = () => {
      setDestination(currentLab(location.pathname, location.hash));
      setVoiceMessage('');
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const routeCommand = useCallback((text: string) => {
    const next = spokenDestination(afterWakePhrase(text) ?? text);
    if (!next) return false;
    const alreadyThere = next === currentLab(location.pathname, location.hash);
    navigate(next);
    setVoiceMessage(alreadyThere ? `Already at ${labNames[next]}.` : `Opened ${labNames[next]}.`);
    return true;
  }, [navigate]);

  const wake = useHandsFree((text) => {
    if (routeCommand(text)) return;
    if (labCommand.current) labCommand.current(text);
    else setVoiceMessage('Say “Open Circuit Bench,” “Open Chemistry Lab,” “Open Physics Lab,” “Open Kids Lab,” or “Go home.”');
  });

  const registerLabCommand = useCallback((handler: LabCommand) => {
    labCommand.current = handler;
    return () => {
      if (labCommand.current === handler) labCommand.current = null;
    };
  }, []);

  return (
    <NavigationContext.Provider value={{ destination, navigate, routeCommand, registerLabCommand, wake, voiceMessage }}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useLabNavigation() {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error('Lab navigation is unavailable.');
  return navigation;
}

export function LabLink({ to, children, ...props }: LabLinkProps) {
  const { navigate } = useLabNavigation();
  return (
    <a {...props} href={labPaths[to]} onClick={(event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target || props.download) return;
      event.preventDefault();
      navigate(to);
    }}>{children}</a>
  );
}
