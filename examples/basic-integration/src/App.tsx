import { useState, useEffect } from 'react';
import { FHIRBlocksClient, useFHIRBlocksRecords, useUploadRecord } from '@fhirblocks/sdk';
import { ethers } from 'ethers';

// Initialize client
const client = new FHIRBlocksClient({
  gatewayUrl: 'http://localhost:3001',
  network: 'localhost'
});

function App() {
  const [signer, setSigner] = useState<ethers.Signer | null>(null);
  const [address, setAddress] = useState<string>('');

  // Connect wallet
  const connectWallet = async () => {
    if (typeof window.ethereum !== 'undefined') {
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send('eth_requestAccounts', []);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();

      setSigner(signer);
      setAddress(address);
      client.setSigner(signer);
    } else {
      alert('Please install MetaMask');
    }
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>FHIRBlocks Example App</h1>

      {!signer ? (
        <button onClick={connectWallet}>Connect Wallet</button>
      ) : (
        <>
          <p>Connected: {address}</p>
          <Dashboard client={client} />
        </>
      )}
    </div>
  );
}

function Dashboard({ client }: { client: FHIRBlocksClient }) {
  const { records, loading, refetch } = useFHIRBlocksRecords(client);
  const { upload, uploading } = useUploadRecord(client);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const record = await upload({
      file,
      name: file.name,
      resourceType: 'DocumentReference'
    });

    if (record) {
      alert('Record uploaded successfully!');
      refetch();
    }
  };

  if (loading) return <div>Loading records...</div>;

  return (
    <div>
      <h2>My Health Records</h2>

      <div style={{ marginBottom: '1rem' }}>
        <input
          type="file"
          onChange={handleFileUpload}
          disabled={uploading}
        />
        {uploading && <span> Uploading...</span>}
      </div>

      <div>
        {records.length === 0 ? (
          <p>No records yet. Upload your first health record!</p>
        ) : (
          <ul>
            {records.map(record => (
              <li key={record.cid}>
                <strong>{record.name}</strong> - {record.resourceType}
                <br />
                <small>CID: {record.cid}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default App;
