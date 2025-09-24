// import type IForkTsCheckerWebpackPlugin from 'fork-ts-checker-webpack-plugin';

// // eslint-disable-next-line @typescript-eslint/no-var-requires
// const ForkTsCheckerWebpackPlugin: typeof IForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');

export const plugins = [
  // Tạm thời vô hiệu hóa ForkTsCheckerWebpackPlugin để tránh lỗi EPIPE
  // new ForkTsCheckerWebpackPlugin({
  //   logger: 'webpack-infrastructure',
  //   typescript: {
  //     configFile: 'tsconfig.json',
  //   },
  //   async: true,
  //   formatter: 'basic',
  // }),
];
