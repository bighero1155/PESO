<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AdminUserSeeder extends Seeder
{
    public function run(): void
    {
        if (DB::table('users')->where('username', 'adminuser')->exists()) {
            $this->command?->warn('Admin "adminuser" already exists. Nothing changed.');
            return;
        }

        $password = Str::password(16, symbols: false);

        DB::table('users')->insert([
            'username'          => 'adminuser',
            'first_name'        => 'Admin',
            'middle_name'       => null,
            'last_name'         => 'User',
            'age'               => '30',
            'address'           => 'Admin Office',
            'contact_number'    => '09123456789',
            'email'             => 'alexvicentvbravo@gmail.com',
            'section'           => null,
            'password'          => Hash::make($password),
            'role'              => 'admin',
            'email_verified_at' => now(),
            'created_at'        => now(),
            'updated_at'        => now(),
        ]);

        $this->command?->info("Admin created. Username: adminuser  Password: {$password}  (shown once, save it)");
    }
}