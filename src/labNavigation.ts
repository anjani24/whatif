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
    return link;
  }));
}
