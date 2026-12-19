import {
  Code,
  Palette,
  BarChart3,
  Layout,
  Megaphone,
  TrendingUp,
  DollarSign,
  Users,
  Scale,
  Headphones,
  Server,
  ShieldCheck,
  PenTool,
  Lock,
  Settings,
  Globe,
} from "lucide-react";

const ICON_MAP = {
  Code,
  Palette,
  BarChart3,
  Layout,
  Megaphone,
  TrendingUp,
  DollarSign,
  Users,
  Scale,
  Headphones,
  Server,
  ShieldCheck,
  PenTool,
  Lock,
  Settings,
  Globe,
};

export function DepartmentIcon({ iconName, className = "w-4 h-4", style }) {
  const IconComp = ICON_MAP[iconName] || Code;
  return <IconComp className={className} style={style} />;
}
