// Small dense linear-algebra helpers (matrices are arrays of row arrays).

export function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function matVec(M, v) {
  return M.map((row) => dot(row, v));
}

export function sum(a) {
  let s = 0;
  for (const x of a) s += x;
  return s;
}

export function mean(a) {
  return sum(a) / a.length;
}

export function isSymmetric(M, tol = 1e-12) {
  for (let i = 0; i < M.length; i++)
    for (let j = i + 1; j < M.length; j++)
      if (Math.abs(M[i][j] - M[j][i]) > tol * (1 + Math.abs(M[i][j]))) return false;
  return true;
}

// Smallest eigenvalue of a symmetric matrix via Jacobi rotations.
// Used only for validation (positive semidefiniteness check).
export function minEigenvalue(M) {
  const n = M.length;
  const A = M.map((r) => r.slice());
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
    if (off < 1e-24) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-30) continue;
        const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p], akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k], aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
      }
    }
  }
  return Math.min(...A.map((r, i) => r[i]));
}
