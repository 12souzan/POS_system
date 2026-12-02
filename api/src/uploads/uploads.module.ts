import { BadRequestException, Controller, Module, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as fs from 'fs';
import { diskStorage } from 'multer';
import { extname, join } from 'path';

export const UPLOAD_DIR = join(process.cwd(), 'uploads');

/** POST /uploads (multipart field "file") -> { url: "/uploads/files/xxx.jpg" }. Any logged-in user. */
@Controller('uploads')
export class UploadsController {
  @Post()
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (_req, _file, cb) => { const dir = join(UPLOAD_DIR, 'files'); fs.mkdirSync(dir, { recursive: true }); cb(null, dir); },
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${extname(file.originalname).toLowerCase() || '.jpg'}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => (/^image\/(png|jpe?g|webp|gif|svg\+xml)$/.test(file.mimetype) ? cb(null, true) : cb(new BadRequestException('Only images are allowed') as any, false)),
  }))
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file received');
    return { url: `/uploads/files/${file.filename}` };
  }
}

@Module({ controllers: [UploadsController] })
export class UploadsModule {}
