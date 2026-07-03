import { GitBranch, Network, Scissors } from 'lucide-react';
import { Topology } from '../types/domain';

export function FiberTopology({ topology }: { topology: Topology }) {
  return (
    <section className="panel topology-panel">
      <div className="panel-heading">
        <div>
          <p>Fiber Path Mapping</p>
          <h2>Coupler and splitter topology</h2>
        </div>
        <Network size={22} />
      </div>
      <div className="topology-canvas">
        <svg viewBox="0 0 100 100" aria-label="fiber topology">
          {topology.routes.map((route, index) => {
            const points = (route.geoJson.points as number[][] | undefined) ?? [[10, 50], [90, 50]];
            const d = points.map((point, i) => `${i === 0 ? 'M' : 'L'} ${point[0]} ${point[1]}`).join(' ');
            return <path key={route.id} d={d} className={`fiber-route route-${index}`} />;
          })}
          {topology.jointBoxes.map((box, index) => (
            <g key={box.id} transform={`translate(${28 + index * 28} ${40 + index * 12})`}>
              <rect x="-4" y="-4" width="8" height="8" rx="2" className={box.hasLoop ? 'joint loop' : 'joint'} />
              <text x="7" y="2">{box.name}</text>
            </g>
          ))}
          {topology.splitters.map((splitter, index) => (
            <g key={splitter.id} transform={`translate(${42 + index * 22} ${58 - index * 22})`}>
              <circle r="4" className="splitter" />
              <text x="7" y="2">{splitter.name}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="topology-legend">
        <span><GitBranch size={15} /> Joint boxes: {topology.jointBoxes.length}</span>
        <span><Scissors size={15} /> Splitters: {topology.splitters.length}</span>
      </div>
    </section>
  );
}
