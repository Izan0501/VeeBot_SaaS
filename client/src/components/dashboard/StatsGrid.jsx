import React from 'react';
import { m } from 'framer-motion';
import { User, BarChart3, Activity, Filter } from 'lucide-react';
import StatCard from '../common/StatCard';
import VeeSpinner from '../common/VeeSpinner';
import { useAuth } from '../../context/AuthContext';

const StatsGrid = ({ variants, candidates, avgScore, lowMatchCount, loading }) => {
    const { user } = useAuth();
    const threshold = user?.min_score ?? 80;
    const lowThreshold = Math.max(0, threshold - 30);
    // Mientras la base responde las tarjetas mostraban ceros, que es un dato falso.
    const valor = (v) => (loading ? <VeeSpinner size={22} /> : v);

    return (
        <m.div variants={variants.container} initial="hidden" animate="visible" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            <m.div variants={variants.item}>
                <StatCard title="Total Candidatos" value={valor(candidates.length)} trend="Base Activa" icon={<User className="text-white" size={20} />} color="bg-indigo-500" />
            </m.div>
            <m.div variants={variants.item}>
                <StatCard title="Top Talents" value={valor(candidates.filter(c => c.score > threshold).length)} trend={`Match > ${threshold}%`} icon={<BarChart3 className="text-white" size={20} />} color="bg-emerald-500" />
            </m.div>
            <m.div variants={variants.item}>
                <StatCard title="Calidad Global" value={valor(`${avgScore}%`)} trend="Score Promedio" icon={<Activity className="text-white" size={20} />} color="bg-violet-500" />
            </m.div>
            <m.div variants={variants.item}>
                <StatCard title="Bajo Ajuste" value={valor(candidates.filter(c => c.score < lowThreshold).length)} trend={`Score < ${lowThreshold}%`} icon={<Filter className="text-white" size={20} />} color="bg-rose-500" />
            </m.div>
        </m.div>
    );
};

export default StatsGrid;