export const sampleFHIRBundle = {
  resourceType: "Bundle",
  id: "test-bundle",
  type: "document",
  timestamp: "2023-09-01T10:30:00Z",
  entry: [
    {
      resource: {
        resourceType: "Patient",
        id: "test-patient",
        name: [
          {
            family: "Doe",
            given: ["John"]
          }
        ],
        gender: "male",
        birthDate: "1980-01-01"
      }
    },
    {
      resource: {
        resourceType: "Observation",
        id: "test-observation",
        status: "final",
        category: [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/observation-category",
                code: "vital-signs"
              }
            ]
          }
        ],
        code: {
          coding: [
            {
              system: "http://loinc.org",
              code: "8310-5",
              display: "Body temperature"
            }
          ]
        },
        subject: {
          reference: "Patient/test-patient"
        },
        valueQuantity: {
          value: 98.6,
          unit: "°F",
          system: "http://unitsofmeasure.org",
          code: "[degF]"
        }
      }
    }
  ]
};

export const sampleIngestSmartRequest = {
  fhirBundle: sampleFHIRBundle,
  ipfsCid: "QmTestFHIRBundle123456789",
  encryptedSymmetricKey: "encrypted-symmetric-key-data-here",
  recordName: "John Doe - Health Record"
};

export const sampleRecord = {
  id: "test-record-id",
  userId: "test-user-id",
  ipfsCid: "QmSampleRecord123456789",
  encryptedSymmetricKey: "encrypted-key-data",
  name: "Sample Health Record",
  recordType: "fhir" as const,
  originalFilename: null,
  mimeType: null,
  fileSize: null,
  createdAt: new Date(),
  updatedAt: new Date()
};

export const testWalletAddresses = {
  user1: "0x1234567890123456789012345678901234567890",
  user2: "0x9876543210987654321098765432109876543210",
  thirdParty: "0xabcdef1234567890abcdef1234567890abcdef12"
};

export const createTestFileBuffer = (content = "Test file content"): Buffer => {
  return Buffer.from(content);
};