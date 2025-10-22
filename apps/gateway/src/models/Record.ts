import { Pool } from 'pg';
import { Record } from '../types';
import { getPool } from '../config/database';

export class RecordModel {
  private pool: Pool;

  constructor() {
    this.pool = getPool();
  }

  async create(recordData: Omit<Record, 'id' | 'createdAt' | 'updatedAt'> & { metadata?: any }): Promise<Record> {
    const query = `
      INSERT INTO records (
        user_id, ipfs_cid, encrypted_symmetric_key, name, 
        record_type, original_filename, mime_type, file_size, metadata
      ) 
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
      RETURNING *
    `;
    
    const values = [
      recordData.userId,
      recordData.ipfsCid,
      recordData.encryptedSymmetricKey,
      recordData.name,
      recordData.recordType,
      recordData.originalFilename,
      recordData.mimeType,
      recordData.fileSize,
      recordData.metadata ? JSON.stringify(recordData.metadata) : null
    ];

    const result = await this.pool.query(query, values);
    const row = result.rows[0];
    
    return {
      id: row.id,
      userId: row.user_id,
      ipfsCid: row.ipfs_cid,
      encryptedSymmetricKey: row.encrypted_symmetric_key,
      name: row.name,
      recordType: row.record_type,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      metadata: row.metadata,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async findByUserId(userId: string): Promise<Record[]> {
    const query = `
      SELECT * FROM records 
      WHERE user_id = $1 
      ORDER BY created_at DESC
    `;
    const result = await this.pool.query(query, [userId]);
    
    return result.rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      ipfsCid: row.ipfs_cid,
      encryptedSymmetricKey: row.encrypted_symmetric_key,
      name: row.name,
      recordType: row.record_type,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
  }

  async findByCid(cid: string): Promise<Record | null> {
    const query = 'SELECT * FROM records WHERE ipfs_cid = $1';
    const result = await this.pool.query(query, [cid]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      ipfsCid: row.ipfs_cid,
      encryptedSymmetricKey: row.encrypted_symmetric_key,
      name: row.name,
      recordType: row.record_type,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      metadata: row.metadata,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async update(recordId: string, updateData: Partial<Omit<Record, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> & { metadata?: any }): Promise<Record> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (updateData.ipfsCid !== undefined) {
      fields.push(`ipfs_cid = $${paramCount++}`);
      values.push(updateData.ipfsCid);
    }

    if (updateData.encryptedSymmetricKey !== undefined) {
      fields.push(`encrypted_symmetric_key = $${paramCount++}`);
      values.push(updateData.encryptedSymmetricKey);
    }

    if (updateData.name !== undefined) {
      fields.push(`name = $${paramCount++}`);
      values.push(updateData.name);
    }

    if (updateData.recordType !== undefined) {
      fields.push(`record_type = $${paramCount++}`);
      values.push(updateData.recordType);
    }

    if (updateData.metadata !== undefined) {
      fields.push(`metadata = $${paramCount++}`);
      values.push(JSON.stringify(updateData.metadata));
    }

    fields.push(`updated_at = NOW()`);
    values.push(recordId);

    const query = `
      UPDATE records 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await this.pool.query(query, values);
    const row = result.rows[0];

    return {
      id: row.id,
      userId: row.user_id,
      ipfsCid: row.ipfs_cid,
      encryptedSymmetricKey: row.encrypted_symmetric_key,
      name: row.name,
      recordType: row.record_type,
      originalFilename: row.original_filename,
      mimeType: row.mime_type,
      fileSize: row.file_size,
      metadata: row.metadata,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}