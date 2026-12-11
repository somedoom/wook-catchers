import {defineConfig} from 'vite';
import tslOperator from 'vite-plugin-tsl-operator';
export default defineConfig({
  plugins:[tslOperator({logs:false})],
  build:{lib:{entry:'pet.js',formats:['es'],fileName:()=> 'chumbii-gpu.js'},outDir:'../dist/vendor',emptyOutDir:false,minify:'esbuild'}
});
