import { createClient } from '@supabase/supabase-js';
import { createPersonalMcpHandler } from '../server/personalMcp.js';
export default createPersonalMcpHandler({ env: process.env, createClient });
