import {defineConfig} from 'vite';
export default defineConfig({base:'./',publicDir:'skirt-public',worker:{format:'es'}, build:{outDir:'dist',sourcemap:false,target:'es2022'}});

