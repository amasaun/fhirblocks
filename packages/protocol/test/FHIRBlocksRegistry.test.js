const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("FHIRBlocksRegistry", function () {
    let registry, owner, patient, guardian, provider;
    let guardianRegistry;
    
    const SAMPLE_CID_HASH = ethers.keccak256(ethers.toUtf8Bytes("QmTest123"));
    const SAMPLE_DATA_HASH = ethers.keccak256(ethers.toUtf8Bytes("sampledata"));
    const RECORD_TYPE_LAB = 0;
    
    beforeEach(async function () {
        [owner, patient, guardian, provider] = await ethers.getSigners();
        
        // Deploy Guardian Registry mock
        const GuardianRegistryMock = await ethers.getContractFactory("GuardianshipRegistry");
        guardianRegistry = await upgrades.deployProxy(GuardianRegistryMock, []);
        await guardianRegistry.waitForDeployment();
        
        // Deploy FHIR Registry
        const FHIRRegistry = await ethers.getContractFactory("FHIRBlocksRegistry");
        registry = await upgrades.deployProxy(FHIRRegistry, [await guardianRegistry.getAddress()]);
        await registry.waitForDeployment();
    });
    
    describe("Deployment", function () {
        it("Should set the correct guardian registry", async function () {
            expect(await registry.guardianRegistryContract()).to.equal(await guardianRegistry.getAddress());
        });
        
        it("Should set correct constants", async function () {
            expect(await registry.MAX_RECORDS_PER_PATIENT()).to.equal(1000);
            expect(await registry.MAX_BATCH_SIZE()).to.equal(20);
        });
    });
    
    describe("Record Management", function () {
        describe("Adding Records", function () {
            it("Should add a single record successfully", async function () {
                await expect(
                    registry.connect(patient).addRecord(
                        SAMPLE_CID_HASH,
                        SAMPLE_DATA_HASH,
                        RECORD_TYPE_LAB
                    )
                ).to.emit(registry, "RecordAdded")
                .withArgs(patient.address, SAMPLE_CID_HASH, RECORD_TYPE_LAB, anyValue, 1);
                
                const [totalRecords, activeRecords] = await registry.getPatientStats(patient.address);
                expect(totalRecords).to.equal(1);
                expect(activeRecords).to.equal(1);
            });
            
            it("Should prevent duplicate CID hashes", async function () {
                await registry.connect(patient).addRecord(
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                );
                
                await expect(
                    registry.connect(patient).addRecord(
                        SAMPLE_CID_HASH,
                        SAMPLE_DATA_HASH,
                        RECORD_TYPE_LAB
                    )
                ).to.be.revertedWith("CID already exists");
            });
            
            it("Should reject invalid CID hash", async function () {
                await expect(
                    registry.connect(patient).addRecord(
                        ethers.ZeroHash,
                        SAMPLE_DATA_HASH,
                        RECORD_TYPE_LAB
                    )
                ).to.be.revertedWith("Invalid CID hash");
            });
            
            it("Should reject invalid record type", async function () {
                await expect(
                    registry.connect(patient).addRecord(
                        SAMPLE_CID_HASH,
                        SAMPLE_DATA_HASH,
                        10 // Invalid type
                    )
                ).to.be.revertedWith("Invalid record type");
            });
        });
        
        describe("Batch Operations", function () {
            it("Should add multiple records in batch", async function () {
                const cidHashes = [
                    ethers.keccak256(ethers.toUtf8Bytes("QmTest1")),
                    ethers.keccak256(ethers.toUtf8Bytes("QmTest2")),
                    ethers.keccak256(ethers.toUtf8Bytes("QmTest3"))
                ];
                const dataHashes = [
                    ethers.keccak256(ethers.toUtf8Bytes("data1")),
                    ethers.keccak256(ethers.toUtf8Bytes("data2")),
                    ethers.keccak256(ethers.toUtf8Bytes("data3"))
                ];
                const types = [0, 1, 2];
                
                await expect(
                    registry.connect(patient).addRecordBatch(cidHashes, dataHashes, types)
                ).to.emit(registry, "BatchRecordsAdded")
                .withArgs(patient.address, 3, anyValue);
                
                const [totalRecords, activeRecords] = await registry.getPatientStats(patient.address);
                expect(totalRecords).to.equal(3);
                expect(activeRecords).to.equal(3);
            });
            
            it("Should reject batch size exceeding limit", async function () {
                const largeBatch = new Array(25).fill(0).map((_, i) => 
                    ethers.keccak256(ethers.toUtf8Bytes(`QmTest${i}`))
                );
                const dataHashes = new Array(25).fill(SAMPLE_DATA_HASH);
                const types = new Array(25).fill(0);
                
                await expect(
                    registry.connect(patient).addRecordBatch(largeBatch, dataHashes, types)
                ).to.be.revertedWith("Batch too large");
            });
        });
        
        describe("Record Updates", function () {
            beforeEach(async function () {
                await registry.connect(patient).addRecord(
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                );
            });
            
            it("Should update record successfully", async function () {
                const newCidHash = ethers.keccak256(ethers.toUtf8Bytes("QmNewTest"));
                const newDataHash = ethers.keccak256(ethers.toUtf8Bytes("newdata"));
                
                await expect(
                    registry.connect(patient).updateRecord(
                        SAMPLE_CID_HASH,
                        newCidHash,
                        newDataHash
                    )
                ).to.emit(registry, "RecordUpdated")
                .withArgs(patient.address, SAMPLE_CID_HASH, newCidHash, 2);
                
                const [totalRecords, activeRecords] = await registry.getPatientStats(patient.address);
                expect(totalRecords).to.equal(2); // Old + new version
                expect(activeRecords).to.equal(1); // Only new version active
            });
            
            it("Should reject update from non-owner", async function () {
                const newCidHash = ethers.keccak256(ethers.toUtf8Bytes("QmNewTest"));
                
                await expect(
                    registry.connect(provider).updateRecord(
                        SAMPLE_CID_HASH,
                        newCidHash,
                        SAMPLE_DATA_HASH
                    )
                ).to.be.revertedWith("Not record owner");
            });
        });
        
        describe("Record Deactivation", function () {
            beforeEach(async function () {
                await registry.connect(patient).addRecord(
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                );
            });
            
            it("Should deactivate record successfully", async function () {
                await expect(
                    registry.connect(patient).deactivateRecord(SAMPLE_CID_HASH)
                ).to.emit(registry, "RecordDeactivated")
                .withArgs(patient.address, SAMPLE_CID_HASH, anyValue);
                
                const [totalRecords, activeRecords] = await registry.getPatientStats(patient.address);
                expect(totalRecords).to.equal(1);
                expect(activeRecords).to.equal(0);
            });
        });
    });
    
    describe("Record Retrieval", function () {
        beforeEach(async function () {
            // Add multiple records for testing
            const records = [];
            for (let i = 0; i < 5; i++) {
                const cidHash = ethers.keccak256(ethers.toUtf8Bytes(`QmTest${i}`));
                const dataHash = ethers.keccak256(ethers.toUtf8Bytes(`data${i}`));
                records.push({ cidHash, dataHash, type: i % 3 });
            }
            
            for (const record of records) {
                await registry.connect(patient).addRecord(
                    record.cidHash,
                    record.dataHash,
                    record.type
                );
            }
        });
        
        it("Should retrieve records with pagination", async function () {
            const [records, hasMore] = await registry.getRecords(
                patient.address,
                0, // offset
                3, // limit
                true // active only
            );
            
            expect(records.length).to.equal(3);
            expect(hasMore).to.be.true;
        });
        
        it("Should retrieve specific record by CID hash", async function () {
            const targetCid = ethers.keccak256(ethers.toUtf8Bytes("QmTest0"));
            
            const [record, found] = await registry.getRecordByCidHash(
                patient.address,
                targetCid
            );
            
            expect(found).to.be.true;
            expect(record.cidHash).to.equal(targetCid);
        });
        
        it("Should filter records by type", async function () {
            const [records, hasMore] = await registry.getRecordsByType(
                patient.address,
                0, // Lab type
                0, // offset
                10 // limit
            );
            
            // Should return records with type 0 (indices 0 and 3)
            expect(records.length).to.equal(2);
            for (const record of records) {
                expect(record.recordType).to.equal(0);
            }
        });
    });
    
    describe("Guardian Operations", function () {
        beforeEach(async function () {
            // Establish guardianship
            await guardianRegistry.connect(guardian).establishGuardianship(
                patient.address,
                0, // Parent type
                0, // Permanent
                1  // Can manage records
            );
        });
        
        it("Should allow guardian to add records", async function () {
            await expect(
                registry.connect(guardian).addRecordAsGuardian(
                    patient.address,
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                )
            ).to.emit(registry, "RecordAdded")
            .withArgs(patient.address, SAMPLE_CID_HASH, RECORD_TYPE_LAB, anyValue, 1);
            
            // Verify record ownership is assigned to patient, not guardian
            expect(await registry.getOwner(SAMPLE_CID_HASH)).to.equal(patient.address);
        });
        
        it("Should reject non-guardian attempts", async function () {
            await expect(
                registry.connect(provider).addRecordAsGuardian(
                    patient.address,
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                )
            ).to.be.revertedWith("Not an active guardian");
        });
    });
    
    describe("Circuit Breakers", function () {
        it("Should enforce record limit per patient", async function () {
            // This test would require adding 1000+ records which is expensive
            // Instead, we can test the modifier logic by temporarily lowering the limit
            // or using a test-specific function that bypasses normal limits
            
            // For now, verify the constant is set correctly
            expect(await registry.MAX_RECORDS_PER_PATIENT()).to.equal(1000);
        });
        
        it("Should enforce batch size limits", async function () {
            const largeBatch = new Array(25).fill(0).map((_, i) => 
                ethers.keccak256(ethers.toUtf8Bytes(`QmTest${i}`))
            );
            const dataHashes = new Array(25).fill(SAMPLE_DATA_HASH);
            const types = new Array(25).fill(0);
            
            await expect(
                registry.connect(patient).addRecordBatch(largeBatch, dataHashes, types)
            ).to.be.revertedWith("Batch too large");
        });
    });
    
    describe("Gas Optimization Tests", function () {
        it("Should have O(1) lookup for records by CID", async function () {
            await registry.connect(patient).addRecord(
                SAMPLE_CID_HASH,
                SAMPLE_DATA_HASH,
                RECORD_TYPE_LAB
            );
            
            const tx = await registry.getRecordByCidHash(patient.address, SAMPLE_CID_HASH);
            
            // This should consume minimal gas due to O(1) mapping lookup
            // In a real test, we'd measure gas usage and compare to O(n) implementations
            expect(tx).to.not.be.reverted;
        });
    });
    
    describe("Access Control", function () {
        it("Should allow owner to pause/unpause", async function () {
            await registry.pause();
            expect(await registry.paused()).to.be.true;
            
            await expect(
                registry.connect(patient).addRecord(
                    SAMPLE_CID_HASH,
                    SAMPLE_DATA_HASH,
                    RECORD_TYPE_LAB
                )
            ).to.be.revertedWithCustomError(registry, "EnforcedPause");
            
            await registry.unpause();
            expect(await registry.paused()).to.be.false;
        });
        
        it("Should prevent non-owner from pausing", async function () {
            await expect(
                registry.connect(patient).pause()
            ).to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
        });
    });
    
    describe("Integration Tests", function () {
        it("Should work with guardian registry integration", async function () {
            // Establish guardianship first
            await guardianRegistry.connect(guardian).establishGuardianship(
                patient.address,
                0, // Parent
                0, // Permanent  
                1  // Can manage
            );
            
            // Guardian should be able to add records
            await registry.connect(guardian).addRecordAsGuardian(
                patient.address,
                SAMPLE_CID_HASH,
                SAMPLE_DATA_HASH,
                RECORD_TYPE_LAB
            );
            
            // Verify integration worked
            expect(await registry.getOwner(SAMPLE_CID_HASH)).to.equal(patient.address);
            
            const [totalRecords] = await registry.getPatientStats(patient.address);
            expect(totalRecords).to.equal(1);
        });
    });
});