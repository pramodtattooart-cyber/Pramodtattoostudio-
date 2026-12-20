
'use client';

import { useState, useEffect } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { StaffMember } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { UserCircle2, Phone, Mail, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function StaffDirectoryPage() {
  const [staff] = useLocalStorage<StaffMember[]>('dukaango-staff', [
      { id: '1', name: 'Rahul Sharma', role: 'Support Manager', phone: '9876543210', email: 'rahul@example.com', status: 'Active' },
      { id: '2', name: 'Priya Patel', role: 'Verification Officer', phone: '9876543211', email: 'priya@example.com', status: 'Active' },
      { id: '3', name: 'Amit Kumar', role: 'Admin', phone: '9876543212', email: 'amit@example.com', status: 'On Leave' },
  ]);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient) return null;

  return (
    <div className="space-y-6">
       <header>
        <h1 className="text-3xl font-black text-gray-900">Staff Directory</h1>
        <p className="text-gray-500 font-medium">Internal team management and roles.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCircle2 className="text-primary" />
            Internal Team
          </CardTitle>
          <CardDescription>View contact details of staff members.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.map((member) => (
                <TableRow key={member.id}>
                  <TableCell className="font-bold text-gray-900">{member.name}</TableCell>
                  <TableCell className="font-medium text-gray-600">{member.role}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                        <a href={`tel:${member.phone}`} title="Call"><Phone className="h-4 w-4 text-gray-400 hover:text-primary" /></a>
                        <a href={`mailto:${member.email}`} title="Email"><Mail className="h-4 w-4 text-gray-400 hover:text-primary" /></a>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={member.status === 'Active' ? 'default' : 'secondary'}>{member.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem>Edit Profile</DropdownMenuItem>
                        <DropdownMenuItem>Change Role</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive">Deactivate</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
