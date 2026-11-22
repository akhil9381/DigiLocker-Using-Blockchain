require('@nomicfoundation/hardhat-toolbox');
require('dotenv').config();

const { LOCAL_RPC_URL, SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY, ETHERSCAN_API_KEY } = process.env;

const networks = {
  hardhat: {
    chainId: 31337,
  },
  localhost: {
    url: LOCAL_RPC_URL || 'http://127.0.0.1:8545',
    chainId: 31337,
  },
};

if (SEPOLIA_RPC_URL && DEPLOYER_PRIVATE_KEY && !DEPLOYER_PRIVATE_KEY.startsWith('YOUR_')) {
  networks.sepolia = {
    url: SEPOLIA_RPC_URL,
    accounts: [DEPLOYER_PRIVATE_KEY],
    chainId: 11155111,
  };
}

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: '0.8.24',
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks,
  etherscan: {
    apiKey: ETHERSCAN_API_KEY || '',
  },
  paths: {
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: './artifacts',
  },
};
