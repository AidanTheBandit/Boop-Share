import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

export default {
  input: 'src/boop-share.js',
  output: [
    {
      file: 'dist/boop-share.js',
      format: 'umd',
      name: 'BoopShare',
      sourcemap: true
    },
    {
      file: 'dist/boop-share.mjs',
      format: 'es',
      sourcemap: true
    }
  ],
  plugins: [
    resolve(),
    commonjs()
  ]
};