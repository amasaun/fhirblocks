import { Pool } from 'pg';
import { User } from '../types';
import { getPool } from '../config/database';

export class UserModel {
  private pool: Pool;

  constructor() {
    this.pool = getPool();
  }

  async findByWalletAddress(walletAddress: string): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE wallet_address = $1';
    const result = await this.pool.query(query, [walletAddress]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      walletAddress: row.wallet_address,
      email: row.email,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async create(walletAddress: string, email?: string): Promise<User> {
    const query = `
      INSERT INTO users (wallet_address, email) 
      VALUES ($1, $2) 
      RETURNING *
    `;
    const result = await this.pool.query(query, [walletAddress, email]);
    
    const row = result.rows[0];
    return {
      id: row.id,
      walletAddress: row.wallet_address,
      email: row.email,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  async findById(id: string): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE id = $1';
    const result = await this.pool.query(query, [id]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      walletAddress: row.wallet_address,
      email: row.email,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}