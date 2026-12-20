import { useEffect, useState } from "react";

export function useAdaptiveLimit() {
	const getLimit = () => {
		if (typeof window === "undefined") return 20;
		if (window.innerWidth >= 1024) return 20;
		if (window.innerWidth >= 768) return 10;
		return 5;
	};

	const [limit, setLimit] = useState<number>(getLimit);

	useEffect(() => {
		const onResize = () => setLimit(getLimit());
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);

	return limit;
}