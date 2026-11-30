import type { LabLoaders } from './contract';

export const labModules: LabLoaders = {
  circuit: () => import('../circuit/CircuitBench').then(({ CircuitBench }) => ({ default: CircuitBench })),
  chemistry: () => import('../chemistry/ChemistryWorkshop'),
  physics: () => import('../App').then(({ App }) => ({ default: App })),
  junior: () => import('../junior/JuniorLab'),
};
