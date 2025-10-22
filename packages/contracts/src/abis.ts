/**
 * Contract ABIs
 * These will be auto-generated from the protocol package after compilation
 */

// Placeholder - will be replaced by build script
export const FHIRBlocksRegistryABI: any[] = [];
export const AccessControlABI: any[] = [];

/**
 * Get ABI for a specific contract
 */
export function getABI(contractName: 'registry' | 'accessControl'): any[] {
  switch (contractName) {
    case 'registry':
      return FHIRBlocksRegistryABI;
    case 'accessControl':
      return AccessControlABI;
    default:
      throw new Error(`Unknown contract: ${contractName}`);
  }
}
