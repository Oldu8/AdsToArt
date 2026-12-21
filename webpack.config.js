const path = require('path');
const fs = require('fs');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');

// GA4 credentials for anonymous stats: .env.analytics (git-ignored) or the
// environment. Without them the build simply sends nothing.
function analyticsEnv() {
  const file = path.resolve(__dirname, '.env.analytics');
  const vars = {};
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (match) vars[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
  const pick = (key) => process.env[key] || vars[key] || '';
  return {
    'process.env.GA_MEASUREMENT_ID': JSON.stringify(pick('GA_MEASUREMENT_ID')),
    'process.env.GA_API_SECRET': JSON.stringify(pick('GA_API_SECRET')),
  };
}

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
      new webpack.DefinePlugin(analyticsEnv()),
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
