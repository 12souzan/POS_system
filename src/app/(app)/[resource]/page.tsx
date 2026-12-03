'use client';
import { notFound, useParams } from 'next/navigation';
import ResourcePage from '@/components/ResourcePage';
import { RESOURCES } from '@/lib/resources';

export default function GenericResource() {
  const { resource } = useParams<{ resource: string }>();
  const res = RESOURCES[resource];
  if (!res) return notFound();
  return <ResourcePage key={resource} res={res} />;
}
