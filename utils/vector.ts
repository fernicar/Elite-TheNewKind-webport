import { Vector3, Matrix3 } from '../types';

export function unit_vector(vec: Vector3): Vector3 {
  const len = Math.sqrt(vec.x * vec.x + vec.y * vec.y + vec.z * vec.z);
  if (len < 1e-9) return { x: 0, y: 0, z: 0 };
  return { x: vec.x / len, y: vec.y / len, z: vec.z / len };
}

export function vector_dot_product(first: Vector3, second: Vector3): number {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

export function mult_vector(vec: Vector3, mat: Matrix3): void {
  const x = vec.x * mat[0].x + vec.y * mat[0].y + vec.z * mat[0].z;
  const y = vec.x * mat[1].x + vec.y * mat[1].y + vec.z * mat[1].z;
  const z = vec.x * mat[2].x + vec.y * mat[2].y + vec.z * mat[2].z;
  vec.x = x;
  vec.y = y;
  vec.z = z;
}

export function mult_matrix(first: Matrix3, second: Matrix3): void {
  const rv: Matrix3 = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
  ];

  for (let i = 0; i < 3; i++) {
    rv[i].x = first[0].x * second[i].x + first[1].x * second[i].y + first[2].x * second[i].z;
    rv[i].y = first[0].y * second[i].x + first[1].y * second[i].y + first[2].y * second[i].z;
    rv[i].z = first[0].z * second[i].x + first[1].z * second[i].y + first[2].z * second[i].z;
  }

  for (let i = 0; i < 3; i++) {
    first[i].x = rv[i].x;
    first[i].y = rv[i].y;
    first[i].z = rv[i].z;
  }
}

// Authentic Elite initial matrix: ship faces toward the camera (-Z) with right-handed det = +1
export function set_init_matrix(mat: Matrix3): void {
  mat[0] = { x: -1.0, y: 0.0, z: 0.0 };
  mat[1] = { x: 0.0, y: 1.0, z: 0.0 };
  mat[2] = { x: 0.0, y: 0.0, z: -1.0 };
}

export function create_init_matrix(): Matrix3 {
  return [
    { x: -1.0, y: 0.0, z: 0.0 },
    { x: 0.0, y: 1.0, z: 0.0 },
    { x: 0.0, y: 0.0, z: -1.0 },
  ];
}

export function clone_matrix(mat: Matrix3): Matrix3 {
  return [
    { x: mat[0].x, y: mat[0].y, z: mat[0].z },
    { x: mat[1].x, y: mat[1].y, z: mat[1].z },
    { x: mat[2].x, y: mat[2].y, z: mat[2].z },
  ];
}

export function tidy_matrix(mat: Matrix3): void {
  // Gram-Schmidt orthonormalization preserving right-handedness (det = +1)
  mat[2] = unit_vector(mat[2]);

  const dot = vector_dot_product(mat[1], mat[2]);
  mat[1] = unit_vector({
    x: mat[1].x - dot * mat[2].x,
    y: mat[1].y - dot * mat[2].y,
    z: mat[1].z - dot * mat[2].z,
  });

  // Fallback if mat[1] collapsed parallel to mat[2]
  if (mat[1].x === 0 && mat[1].y === 0 && mat[1].z === 0) {
    const ref: Vector3 = Math.abs(mat[2].y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const d2 = vector_dot_product(ref, mat[2]);
    mat[1] = unit_vector({
      x: ref.x - d2 * mat[2].x,
      y: ref.y - d2 * mat[2].y,
      z: ref.z - d2 * mat[2].z,
    });
  }

  // mat[0] = mat[1] x mat[2] (exact Elite vector.c convention)
  mat[0] = {
    x: mat[1].y * mat[2].z - mat[1].z * mat[2].y,
    y: mat[1].z * mat[2].x - mat[1].x * mat[2].z,
    z: mat[1].x * mat[2].y - mat[1].y * mat[2].x,
  };
}
