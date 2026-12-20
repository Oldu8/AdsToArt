const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
  const mode = argv?.mode || env?.mode || 'production';
  return {
    mode,
    // Service workers and content scripts can't use eval-based source maps.
    devtool: mode === 'development' ? 'inline-cheap-source-map' : false,
    entry: {
      'content.bundle': './src/content.js',
      background: './src/background.js',
      'popup/popup': './src/popup/popup.js',
    },
    output: {
      filename: '[name].js',
      path: path.resolve(__dirname, 'build'),
      clean: true,
    },
    module: {
      rules: [
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: {
            loader: 'babel-loader',
            options: {
              // Chrome-only extension: no need to transpile modern syntax.
              presets: [['@babel/preset-env', { targets: 'chrome >= 110' }]],
            },
          },
        },
      ],
    },
    plugins: [
      new CopyWebpackPlugin({
        patterns: [
          { from: 'src/popup/index.css', to: 'popup/index.css' },
          { from: 'src/popup/popup.html', to: 'popup/popup.html' },
          {
            from: 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2',
            to: 'popup/fonts/archivo-latin-wdth-normal.woff2',
          },
          {
            from: 'node_modules/@fontsource-variable/doto/files/doto-latin-wght-normal.woff2',
            to: 'popup/fonts/doto-latin-wght-normal.woff2',
          },
          { from: 'src/dnr_rules.json', to: 'dnr_rules.json' },
        ],
      }),
    ],
  };
};
