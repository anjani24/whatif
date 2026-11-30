import './labNavigation.css';

const modes = [
  { id: 'lobby', label: 'Back to labs', href: '/' },
  { id: 'circuit', label: 'Circuit Bench', href: '/circuit/' },
  { id: 'chemistry', label: 'Chemistry Lab', href: '/chemistry/' },
  { id: 'physics', label: 'Physics Lab', href: '/physics/' },
  { id: 'junior', label: 'Kids Lab', href: '/junior/' },
];

const navigation = document.getElementById('whatif-lab-nav');
if (navigation) {
  navigation.replaceChildren(...modes.map(({ id, label, href }) => {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    if (navigation.dataset.mode === id) link.setAttribute('aria-current', 'page');
    if (navigation.dataset.mode === 'junior' && id !== 'junior') {
      let hold: ReturnType<typeof setTimeout> | undefined;
      const stop = () => {
        clearTimeout(hold);
        hold = undefined;
        delete link.dataset.holding;
      };
      const start = () => {
        if (hold !== undefined) return;
        link.dataset.holding = '';
        hold = setTimeout(() => window.location.assign(href), 2000);
      };
      link.setAttribute('aria-label', `${label} (hold for two seconds)`);
      link.title = 'Grown-ups: hold for two seconds to switch labs';
      link.addEventListener('click', (event) => event.preventDefault());
      link.addEventListener('auxclick', (event) => event.preventDefault());
      link.addEventListener('contextmenu', (event) => event.preventDefault());
      link.addEventListener('pointerdown', (event) => { if (event.button === 0) start(); });
      link.addEventListener('pointermove', (event) => {
        const bounds = link.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right
          || event.clientY < bounds.top || event.clientY > bounds.bottom) stop();
      });
      for (const event of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) link.addEventListener(event, stop);
      window.addEventListener('blur', stop);
      link.addEventListener('dragstart', (event) => { event.preventDefault(); stop(); });
      link.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); start(); }
      });
      link.addEventListener('keyup', stop);
    }
    return link;
  }));
}
