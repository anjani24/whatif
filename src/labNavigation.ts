import './labNavigation.css';

const modes = [
  { id: 'circuit', label: 'Circuit Bench', href: '/#bench' },
  { id: 'chemistry', label: 'Chemistry Lab', href: '/src/chemistry/' },
  { id: 'junior', label: 'Kids Lab', href: '/src/junior/' },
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
