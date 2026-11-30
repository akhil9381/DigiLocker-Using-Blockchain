'use strict';

module.exports = Object.freeze({
  networks: {
    hardhat: {
      chainId: 31337,
      confirmations: 1,
    },
    localhost: {
      chainId: 31337,
      confirmations: 1,
    },
    sepolia: {
      chainId: 11155111,
      confirmations: 2,
    },
  },
  defaultDemoIssuer: {
    name: 'National Institute of Technology',
    metadataURI: 'ipfs://demo-issuer-metadata',
  },
});
