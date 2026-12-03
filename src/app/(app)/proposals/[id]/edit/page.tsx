'use client';
import { useParams } from 'next/navigation';
import ProposalForm from '@/components/ProposalForm';
export default function EditProposal() { const { id } = useParams<{ id: string }>(); return <ProposalForm id={id} />; }
