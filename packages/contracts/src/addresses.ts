/**
 * Deployed contract addresses per network
 */

export interface ContractAddresses {
  registry: string;
  accessControl: string;
}

/**
 * Contract addresses for each supported network
 */
export const addresses: Record<string, ContractAddresses> = {
  localhost: {
    registry: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    accessControl: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512'
  },
  sepolia: {
    registry: '0x0000000000000000000000000000000000000000', // TODO: Deploy
    accessControl: '0x0000000000000000000000000000000000000000' // TODO: Deploy
  },
  'arbitrum-sepolia': {
    registry: '0x0000000000000000000000000000000000000000', // TODO: Deploy
    accessControl: '0x0000000000000000000000000000000000000000' // TODO: Deploy
  },
  'polygon-mumbai': {
    registry: '0x0000000000000000000000000000000000000000', // TODO: Deploy
    accessControl: '0x0000000000000000000000000000000000000000' // TODO: Deploy
  }
};

/**
 * Get contract addresses for a specific network
 */
export function getAddresses(network: string): ContractAddresses {
  const networkAddresses = addresses[network];
  if (!networkAddresses) {
    throw new Error(`Unknown network: ${network}`);
  }
  return networkAddresses;
}
