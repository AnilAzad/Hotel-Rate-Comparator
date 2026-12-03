import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createHotelRouter } from './routes/hotelRoutes';
import { createMockSupplierHandler } from './suppliers/mockSupplier';

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173' }));
app.use(express.json());
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/supplierA/hotels', createMockSupplierHandler('Supplier A'));
app.get('/supplierB/hotels', createMockSupplierHandler('Supplier B'));
app.use('/api', createHotelRouter());

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`Hotel comparator API listening on http://localhost:${port}`));
