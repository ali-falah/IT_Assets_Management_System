import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Request, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BulkDeleteUsersDto } from './dto/bulk-delete-users.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { ImportUsersDto } from './dto/import-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles('admin', 'technician', 'viewer')
  findAll(@Query('limit') limit?: string) {
    return this.usersService.findAll(Number(limit));
  }

  @Post()
  @Roles('admin')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('import')
  @Roles('admin')
  import(@Body() importUsersDto: ImportUsersDto) {
    return this.usersService.bulkImportEmployees(importUsersDto.users);
  }

  @Get('me')
  @Roles('admin', 'technician', 'viewer')
  getProfile(@Request() req: any) {
    return this.usersService.findById(req.user.userId);
  }

  @Post('me/change-password')
  @Roles('admin', 'technician', 'viewer')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(@Request() req: any, @Body() changePasswordDto: ChangePasswordDto) {
    return this.usersService.changePassword(
      req.user.userId,
      changePasswordDto.currentPassword,
      changePasswordDto.newPassword,
    );
  }

  @Get(':id')
  @Roles('admin', 'technician', 'viewer')
  findOne(@Param('id') id: string) {
    return this.usersService.findById(id);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.update(id, updateUserDto);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id') id: string, @Request() req: any, @Query('force') force: string) {
    return this.usersService.remove(id, req.user?.userId, force === 'true');
  }

  @Post('bulk-delete')
  @Roles('admin')
  bulkRemove(@Body() bulkDeleteDto: BulkDeleteUsersDto, @Request() req: any, @Query('force') force: string) {
    return this.usersService.bulkRemove(bulkDeleteDto.ids, req.user?.userId, force === 'true');
  }
}
