const path = require('path');

module.exports = {
  mode: 'production',
  entry: './src/widget.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'byebut-widget.js',
    library: 'ByeButWidget',
    libraryTarget: 'umd',
    globalObject: 'this',
  },
  resolve: {
    extensions: ['.ts', '.js'],
    alias: {
      '@': path.resolve(__dirname, '../src'),
    },
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
    ],
  },
  externals: {
    axios: 'axios',
  },
};
