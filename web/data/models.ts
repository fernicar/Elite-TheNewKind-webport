
import { ShipType } from '../types';

export interface ShipModel2D {
  points: {x: number, y: number}[];
  color: string;
  scale: number;
}

const SHIP_SHAPES: Record<number, ShipModel2D> = {
  [ShipType.PLAYER]: {
    points: [ {x:0, y:-20}, {x:15, y:20}, {x:0, y:10}, {x:-15, y:20} ], // Arrow
    color: '#00ff00',
    scale: 1
  },
  [ShipType.COBRA3]: {
    points: [ {x:0, y:-30}, {x:40, y:20}, {x:0, y:10}, {x:-40, y:20} ], // Wide Wedge
    color: '#ffffff',
    scale: 1.5
  },
  [ShipType.CORIOLIS]: {
    points: [ 
      {x:-30, y:-30}, {x:30, y:-30}, {x:50, y:0}, 
      {x:30, y:30}, {x:-30, y:30}, {x:-50, y:0} 
    ], // Hexagon
    color: '#ffff00',
    scale: 2
  },
  [ShipType.DODEC]: {
    points: [
      {x:-20, y:-35}, {x:20, y:-35}, {x:40, y:-20}, {x:40, y:20}, 
      {x:20, y:35}, {x:-20, y:35}, {x:-40, y:20}, {x:-40, y:-20}
    ], // Octagon
    color: '#00ffff',
    scale: 2.5
  },
  [ShipType.VIPER]: {
    points: [ {x:0, y:-25}, {x:10, y:10}, {x:15, y:25}, {x:0, y:15}, {x:-15, y:25}, {x:-10, y:10} ], // Sharp Fighter
    color: '#ff0000',
    scale: 1
  },
  [ShipType.SIDEWINDER]: {
    points: [ {x:0, y:-20}, {x:15, y:10}, {x:0, y:5}, {x:-15, y:10} ], // Small triangle
    color: '#ffffff',
    scale: 0.8
  },
  [ShipType.MAMBA]: {
    points: [ {x:0, y:-25}, {x:15, y:15}, {x:5, y:25}, {x:-5, y:25}, {x:-15, y:15} ], // Racer
    color: '#ff8800',
    scale: 1
  },
  [ShipType.KRAIT]: {
    points: [ {x:0, y:-30}, {x:25, y:5}, {x:0, y:25}, {x:-25, y:5} ], // Kite shape
    color: '#aaaaaa',
    scale: 1.1
  },
  [ShipType.ADDER]: {
    points: [ {x:0, y:-20}, {x:15, y:15}, {x:-15, y:15} ], // Basic Delta
    color: '#aa8888',
    scale: 0.9
  },
  [ShipType.GECKO]: {
    points: [ {x:0, y:-20}, {x:15, y:5}, {x:10, y:20}, {x:-10, y:20}, {x:-15, y:5} ], // Bat shape
    color: '#88aaaa',
    scale: 1
  },
  [ShipType.COBRA1]: {
    points: [ {x:0, y:-25}, {x:30, y:15}, {x:0, y:10}, {x:-30, y:15} ], // Rounded Cobra
    color: '#dddddd',
    scale: 1.3
  },
  [ShipType.PYTHON]: {
    points: [ {x:0, y:-40}, {x:20, y:30}, {x:0, y:20}, {x:-20, y:30} ], // Long Wedge
    color: '#ffaa00',
    scale: 1.8
  },
  [ShipType.BOA]: {
    points: [ {x:0, y:-45}, {x:25, y:35}, {x:0, y:25}, {x:-25, y:35} ], // Bigger Python
    color: '#0088ff',
    scale: 2.0
  },
  [ShipType.ANACONDA]: {
    points: [ {x:0, y:-60}, {x:15, y:-20}, {x:25, y:40}, {x:0, y:30}, {x:-25, y:40}, {x:-15, y:-20} ], // Freighter
    color: '#888888',
    scale: 2.2
  },
  [ShipType.HERMIT]: {
    points: [ {x:-30, y:-30}, {x:30, y:-20}, {x:20, y:30}, {x:-20, y:20} ], // Rock shape
    color: '#aaaaaa',
    scale: 2
  },
  [ShipType.FER_DE_LANCE]: {
    points: [ {x:0, y:-40}, {x:15, y:20}, {x:0, y:30}, {x:-15, y:20} ], // Sleek
    color: '#ffffff',
    scale: 1.6
  },
  [ShipType.MORAY]: {
    points: [ {x:0, y:-30}, {x:20, y:0}, {x:10, y:20}, {x:-10, y:20}, {x:-20, y:0} ], // Star Boat
    color: '#ff4444',
    scale: 1.4
  },
  [ShipType.THARGOID]: {
    points: [ {x:0, y:-30}, {x:21, y:-21}, {x:30, y:0}, {x:21, y:21}, {x:0, y:30}, {x:-21, y:21}, {x:-30, y:0}, {x:-21, y:-21} ], // Octagon
    color: '#00ff00',
    scale: 1.8
  },
  [ShipType.THARGLET]: {
    points: [ {x:0, y:-10}, {x:7, y:-7}, {x:10, y:0}, {x:7, y:7}, {x:0, y:10}, {x:-7, y:7}, {x:-10, y:0}, {x:-7, y:-7} ], // Small Octagon
    color: '#00ff00',
    scale: 0.5
  },
  [ShipType.CONSTRICTOR]: {
    points: [ {x:0, y:-35}, {x:20, y:20}, {x:0, y:15}, {x:-20, y:20} ], // Strong fighter
    color: '#ffffff',
    scale: 1.6
  },
  [ShipType.COUGAR]: {
    points: [ {x:0, y:-40}, {x:25, y:10}, {x:10, y:30}, {x:-10, y:30}, {x:-25, y:10} ], // Cloakedish
    color: '#440044',
    scale: 1.7
  },
  [ShipType.SHUTTLE]: {
    points: [ {x:-15, y:-20}, {x:15, y:-20}, {x:15, y:20}, {x:-15, y:20} ], // Box
    color: '#ffffff',
    scale: 1.2
  },
  [ShipType.TRANSPORTER]: {
    points: [ {x:-15, y:-30}, {x:15, y:-30}, {x:15, y:30}, {x:-15, y:30} ], // Long Box
    color: '#cccccc',
    scale: 1.5
  },
  [ShipType.MISSILE]: {
    points: [ {x:0, y:-10}, {x:3, y:10}, {x:-3, y:10} ], // Small triangle
    color: '#ffaaaa',
    scale: 0.5
  },
  [ShipType.ASTEROID]: {
    points: [ {x:-20, y:-20}, {x:10, y:-25}, {x:25, y:0}, {x:15, y:20}, {x:-15, y:25}, {x:-25, y:5} ],
    color: '#aaaaaa',
    scale: 1.5
  },
  [ShipType.ROCK]: {
    points: [ {x:-10, y:-10}, {x:5, y:-12}, {x:12, y:0}, {x:7, y:10}, {x:-7, y:12}, {x:-12, y:2} ],
    color: '#aaaaaa',
    scale: 0.8
  },
  [ShipType.CARGO]: {
    points: [ {x:-10, y:-10}, {x:10, y:-10}, {x:10, y:10}, {x:-10, y:10} ], // Square
    color: '#ffff00',
    scale: 0.6
  },
  [ShipType.ALLOY]: {
    points: [ {x:-10, y:-5}, {x:10, y:-5}, {x:5, y:5}, {x:-5, y:5} ], // Plate
    color: '#888888',
    scale: 0.6
  },
  [ShipType.PLANET]: {
    points: [], // Rendered as circle
    color: '#00aa00',
    scale: 10
  },
  [ShipType.SUN]: {
    points: [], // Rendered as circle
    color: '#ffaa00',
    scale: 12
  }
};

// Default shape for unknowns
const DEFAULT_SHAPE: ShipModel2D = {
  points: [ {x:0, y:-10}, {x:10, y:10}, {x:-10, y:10} ],
  color: '#ffffff',
  scale: 1
};

export function getShipShape(type: ShipType): ShipModel2D {
  // Handle Lone/Special types by mapping to base type
  if (type === ShipType.COBRA3_LONE) return SHIP_SHAPES[ShipType.COBRA3];
  if (type === ShipType.PYTHON_LONE) return SHIP_SHAPES[ShipType.PYTHON];
  
  return SHIP_SHAPES[type] || DEFAULT_SHAPE;
}
