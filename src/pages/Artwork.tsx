import { useState, useEffect, useRef, useMemo } from "react";
import SignedImage from "@/components/SignedImage";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useListFilters } from "@/hooks/useListFilters";
import { useCompanyScope } from "@/contexts/CompanyScopeContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { 
  Search, 
  Plus, 
  Download, 
  Eye, 
  Check,
  CheckCircle,
  ChevronsUpDown,
  XCircle,
  Clock,
  FileImage,
  FileText,
  Edit,
  Trash2,
  ArrowLeft,
  Package,
  LayoutGrid,
  List,
  ImageIcon,
  FolderOpen,
  Upload,
  Loader2,
  Mail
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { downloadStorageObject, normalizeStorageObjectPath } from "@/lib/storageUrl";
import { useToast } from "@/hooks/use-toast";
import { useActiveCompany } from "@/hooks/useActiveCompany";
import { getCached, setCached } from "@/lib/pageCache";
import { useBrandFilter } from "@/hooks/useBrandFilter";
import { BrandSelect } from "@/components/BrandSelect";
import { ManageBrandsDialog } from "@/components/ManageBrandsDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { FilterBar } from "@/components/layout/FilterBar";
import { SummaryStrip } from "@/components/layout/SummaryStrip";
import { EmptyState } from "@/components/layout/EmptyState";
import { KindSelect } from "@/components/KindSelect";
import { useCompanyPortalFeatures } from "@/hooks/useCompanyPortalFeatures";
import { useKindFilter } from "@/hooks/useKindFilter";
import {
  buildManualArtworkPreviewPath,
  createFlatArtworkPreviewFromArtwork,
  isLegacyGeneratedTemplateMockupUrl,
  isUsableArtworkPreviewUrl,
} from "@/lib/artworkPreview";
import AddArtworkDialog from "@/components/AddArtworkDialog";
import BulkArtworkUploadDialog from "@/components/BulkArtworkUploadDialog";
import ArtworkViewerDialog, { getArtworkThumbnail } from "@/components/ArtworkViewerDialog";
import { CustomerArtworkTab } from "@/components/CustomerArtworkTab";
import { cn } from "@/lib/utils";
import PdfThumbnail from "@/components/PdfThumbnail";
import { FileArchive, FileCode, AlertCircle } from "lucide-react";
import JSZip from "jszip";

interface ProductTemplate {
  id: string;
  name: string;
  description: string | null;
  thumbnail_url: string | null;
  brand_id?: string | null;
  product_type?: string | null;
}

interface Product {
  id: string;
  name: string;
  item_id: string | null;
  template_id: string | null;
  company_id: string;
  image_url: string | null;
  brand_id?: string | null;
  product_type?: string | null;
  /** Customer's spec notes from the portal ("Specs / notes" box). */
  description?: string | null;
  /** Last time staff emailed the customer that proofs are ready. */
  proof_notified_at?: string | null;
}

// Artwork status types
type ArtworkStatus = 'approved' | 'pending' | 'no_art';

interface ArtworkFile {
  id: string;
  sku: string;
  filename: string;
  artwork_url: string;
  preview_url: string | null;
  is_approved: boolean;
  approved_at: string | null;
  notes: string | null;
  created_at: string;
  company_id: string;
  artwork_type?: string | null;
}

const Artwork = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // Filters (and the active tab) survive leaving for the rejected archive / reconcile pages
  // and coming back. Kept out of the URL on purpose: the fetch effect below re-runs on any
  // query-string change.
  const { filters, set: setFilter } = useListFilters("artwork", {
    search: "",
    status: "all",
    state: "all",
    company: "all",
    tab: "proofs",
  });
  const searchQuery = filters.search;
  const setSearchQuery = (value: string) => setFilter("search", value);
  const statusFilter = filters.status;
  const setStatusFilter = (value: string) => setFilter("status", value);
  const stateFilter = filters.state;
  const setStateFilter = (value: string) => setFilter("state", value);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [statePopoverOpen, setStatePopoverOpen] = useState(false);
  const [statePopoverOpen2, setStatePopoverOpen2] = useState(false);
  const US_STATES = [
    'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
    'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
    'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'
  ];
  // The header's master company filter overrides the page's own company dropdown.
  const { scopeCompanyId } = useCompanyScope();
  const companyFilter = scopeCompanyId ?? filters.company;
  const setCompanyFilter = (value: string) => setFilter("company", value);
  const [companies, setCompanies] = useState<any[]>([]);
  const { activeCompanyId, isVibeAdmin: isVibeAdminFromCtx, loading: companyCtxLoading } = useActiveCompany();
  const [isVibeAdmin, setIsVibeAdmin] = useState<boolean | null>(null);
  const [userCompanyId, setUserCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Brand filter follows the one chosen on Products (persisted per company).
  const brandCompanyId = isVibeAdmin ? (companyFilter !== 'all' ? companyFilter : null) : userCompanyId;
  const { brands, brandFilter, setBrandFilter, matches: matchesBrand, brandName, refresh: refreshBrands } = useBrandFilter(brandCompanyId);
  const [manageBrandsOpen, setManageBrandsOpen] = useState(false);
  // SKUs per brand for the dropdown counts (same numbers as the Products page).
  const [brandCounts, setBrandCounts] = useState<Record<string, number>>({});
  // Kind filter (Boxes / Foils / Other) only for companies with order_picker groups configured.
  const { orderPicker: kindConfig } = useCompanyPortalFeatures(brandCompanyId);
  const { kindFilter, setKindFilter, matches: matchesKind, matchesAny: matchesAnyKind } = useKindFilter(brandCompanyId, kindConfig);
  // product_type of every product in each template, so a folder can be matched against a kind.
  const [templateProductTypes, setTemplateProductTypes] = useState<Record<string, (string | null)[]>>({});
  
  // Template/Product hierarchy
  const [templates, setTemplates] = useState<ProductTemplate[]>([]);
  const [singleProducts, setSingleProducts] = useState<Product[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<ProductTemplate | null>(null);
  const [showingSingleProducts, setShowingSingleProducts] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [artworkFiles, setArtworkFiles] = useState<ArtworkFile[]>([]);

  // PDF previews are generated at upload time. Do not backfill them on page load:
  // loading a large artwork grid should not download/rasterize dozens of PDFs.

  const [productArtworkLoading, setProductArtworkLoading] = useState(false);
  const [rejectedFiles, setRejectedFiles] = useState<any[]>([]);
  const selectedProductIdRef = useRef<string | null>(null);
  
  // Artwork counts per product SKU
  const [artworkCounts, setArtworkCounts] = useState<Record<string, { total: number; approved: number; pending: number }>>({});
  const [customerPendingCount, setCustomerPendingCount] = useState(0);
  
  // Artwork thumbnails per SKU (for product tiles)
  const [skuArtworkThumbnails, setSkuArtworkThumbnails] = useState<Record<string, string | null>>({});
  // PDF artwork URLs per SKU (fallback when no image thumbnail exists)
  const [skuPdfArtworkUrls, setSkuPdfArtworkUrls] = useState<Record<string, string>>({});
  
  // Template total artwork file counts
  const [templateArtworkCounts, setTemplateArtworkCounts] = useState<Record<string, number>>({});
  
  // Template artwork status
  const [templateStatus, setTemplateStatus] = useState<Record<string, ArtworkStatus>>({});

  // Rejected file counts per SKU (deduped by original_artwork_id, falling back to filename,
  // so repeated reject-clicks on the same file count as 1)
  const rejectedCountsBySku = useMemo(() => {
    const seenBySku: Record<string, Set<string>> = {};
    rejectedFiles.forEach((f: any) => {
      if (!f?.sku) return;
      const key = f.original_artwork_id || f.filename || f.id;
      if (!seenBySku[f.sku]) seenBySku[f.sku] = new Set();
      seenBySku[f.sku].add(String(key));
    });
    const m: Record<string, number> = {};
    Object.entries(seenBySku).forEach(([sku, set]) => { m[sku] = set.size; });
    return m;
  }, [rejectedFiles]);


  // Rejected file counts per template (sum of SKU rejections for products in template)
  const templateRejectedCounts = useMemo(() => {
    const m: Record<string, number> = {};
    templates.forEach(t => {
      const skus = products.filter(p => p.template_id === t.id).map(p => p.item_id).filter(Boolean) as string[];
      let n = 0;
      skus.forEach(sku => { n += rejectedCountsBySku[sku] || 0; });
      if (n > 0) m[t.id] = n;
    });
    return m;
  }, [templates, products, rejectedCountsBySku]);
  
  // Derived template thumbnails from product artwork (fallback when template.thumbnail_url is null)
  const [templateDerivedThumbnails, setTemplateDerivedThumbnails] = useState<Record<string, string>>({});
  
  // View mode
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  
  // Download zip loading state
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [notifyingCustomer, setNotifyingCustomer] = useState(false);
  const [proofRecipientsOpen, setProofRecipientsOpen] = useState(false);
  const [proofRecipientsLoading, setProofRecipientsLoading] = useState(false);
  const [proofRecipientsError, setProofRecipientsError] = useState("");
  const [proofRecipientEmails, setProofRecipientEmails] = useState<string[]>([]);
  const [selectedProofEmails, setSelectedProofEmails] = useState<string[]>([]);
  
  // Dialogs
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [bulkUploadDialogOpen, setBulkUploadDialogOpen] = useState(false);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false);
  const [editThumbnailDialogOpen, setEditThumbnailDialogOpen] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ArtworkFile | null>(null);
  const [selectedFile, setSelectedFile] = useState<any>(null);
  const [newThumbnailFile, setNewThumbnailFile] = useState<File | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [approvalData, setApprovalData] = useState({
    printName: '',
    signature: '',
    date: new Date().toISOString().split('T')[0]
  });
  
  const { toast } = useToast();

  useEffect(() => {
    // Wait for role check to complete (isVibeAdmin will be non-null)
    // For non-admin users, also wait for userCompanyId to be set
    if (isVibeAdmin === null) return; // Still loading role
    
    const shouldFetch = isVibeAdmin === true || (isVibeAdmin === false && userCompanyId !== null);
    
    if (shouldFetch) {
      // fetchTemplates also populates artworkFiles to avoid a duplicate artwork_files fetch.
      fetchTemplates();
      fetchRejectedArtwork();
      fetchAvailableStates();
      if (isVibeAdmin) {
        fetchCompanies();
      }
    }
    
    const searchParam = searchParams.get('search');
    if (searchParam) {
      setSearchQuery(searchParam);
    }
  }, [searchParams, isVibeAdmin, userCompanyId, companyFilter, stateFilter]);

  useEffect(() => {
    if (selectedTemplate) {
      fetchProductsForTemplate();
    }
  }, [selectedTemplate, companyFilter, stateFilter]);

  useEffect(() => {
    selectedProductIdRef.current = selectedProduct?.id ?? null;

    if (selectedProduct) {
      setArtworkFiles([]);
      setSelectedFile(null);
      setPreviewDialogOpen(false);
      fetchArtworkForProduct(selectedProduct);
    } else {
      setProductArtworkLoading(false);
    }
  }, [selectedProduct?.id, selectedProduct?.item_id, statusFilter]);

  useEffect(() => {
    if (companyCtxLoading) return;

    // If a non-admin user hasn't selected an active company yet, don't keep the page stuck on "Loading..."
    if (!isVibeAdminFromCtx && !activeCompanyId) {
      setIsVibeAdmin(false);
      setUserCompanyId(null);
      setLoading(false);
      return;
    }

    setIsVibeAdmin(isVibeAdminFromCtx);
    setUserCompanyId(activeCompanyId);
  }, [companyCtxLoading, isVibeAdminFromCtx, activeCompanyId]);

  const fetchCompanies = async () => {
    const { data } = await supabase.from('companies').select('*').order('name');
    if (data) setCompanies(data);
  };

  const fetchAvailableStates = async () => {
    try {
      let query = supabase
        .from('product_states')
        .select('state');
      
      const { data: statesData } = await query;
      if (statesData) {
        const uniqueStates = [...new Set(statesData.map(s => s.state))].sort();
        setAvailableStates(uniqueStates);
      }
    } catch (error) {
      console.error('Error fetching states:', error);
    }
  };

  // Everything fetchTemplates derives, so a return visit can paint the last result at once.
  type TemplateSnapshot = {
    templateProductTypes: Record<string, (string | null)[]>;
    brandCounts: Record<string, number>;
    singleProducts: any[];
    customerPendingCount: number;
    artworkFiles: any[];
    artworkCounts: Record<string, { total: number; approved: number; pending: number }>;
    skuThumbnails: Record<string, string | null>;
    skuPdfUrls: Record<string, string>;
    templateStatus: Record<string, ArtworkStatus>;
    templateArtworkCounts: Record<string, number>;
    derivedThumbs: Record<string, string>;
    templates: any[];
  };

  const templateCacheKey = `artwork:templates:${isVibeAdmin ? `admin:${companyFilter}` : `company:${userCompanyId ?? ''}`}:${stateFilter}`;

  const applyTemplateSnapshot = (snap: TemplateSnapshot) => {
    setTemplateProductTypes(snap.templateProductTypes);
    setBrandCounts(snap.brandCounts);
    setSingleProducts(snap.singleProducts);
    setCustomerPendingCount(snap.customerPendingCount);
    if (!selectedProductIdRef.current) setArtworkFiles(snap.artworkFiles);
    setArtworkCounts(snap.artworkCounts);
    setSkuArtworkThumbnails(snap.skuThumbnails);
    setSkuPdfArtworkUrls(snap.skuPdfUrls);
    setTemplateStatus(snap.templateStatus);
    setTemplateArtworkCounts(snap.templateArtworkCounts);
    setTemplateDerivedThumbnails(snap.derivedThumbs);
    setTemplates(snap.templates);
  };

  const fetchTemplates = async () => {
    const cachedSnapshot = getCached<TemplateSnapshot>(templateCacheKey);
    if (cachedSnapshot) {
      applyTemplateSnapshot(cachedSnapshot);
      setLoading(false);
    }

    try {
      // Get all products
      let productsQuery = supabase
        .from('products')
        .select('id, name, item_id, template_id, company_id, image_url, brand_id, product_type')
        .limit(50000);

      if (!isVibeAdmin && userCompanyId) {
        productsQuery = productsQuery.eq('company_id', userCompanyId);
      } else if (isVibeAdmin && companyFilter !== 'all') {
        productsQuery = productsQuery.eq('company_id', companyFilter);
      }

      const { data: productsData } = await productsQuery;

      const productTypesByTemplate = (productsData || []).reduce<Record<string, (string | null)[]>>((acc, p) => {
        if (p.template_id) (acc[p.template_id] ||= []).push(p.product_type ?? null);
        return acc;
      }, {});
      const countsByBrand = (productsData || []).reduce<Record<string, number>>((acc, p) => {
        const key = p.brand_id || 'none';
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
      setTemplateProductTypes(productTypesByTemplate);
      setBrandCounts(countsByBrand);

      // If state filter is active, get product IDs for that state and filter
      let filteredProductsData = productsData || [];
      if (stateFilter !== 'all') {
        const { data: stateProducts } = await supabase
          .from('product_states')
          .select('product_id')
          .eq('state', stateFilter);
        const stateProductIds = new Set(stateProducts?.map(sp => sp.product_id) || []);
        filteredProductsData = filteredProductsData.filter(p => stateProductIds.has(p.id));
      }
      
      const templateIds = [...new Set(filteredProductsData.filter(p => p.template_id).map(p => p.template_id))];
      
      // Get single products (no template)
      const singleProds = filteredProductsData.filter(p => !p.template_id);
      setSingleProducts(singleProds);
      
      // Fetch templates
      const { data: templatesData } = await supabase
        .from('product_templates')
        .select('*')
        .in('id', templateIds.length > 0 ? templateIds : ['none'])
        .order('name');
      
      // Fetch all artwork rows once (parallel pagination) and reuse for
      // both the artwork list and the per-SKU template counts/thumbnails.
      // This replaces what used to be a separate fetchAllArtwork() call.
      const buildArtworkBaseQuery = () => {
        let q = supabase
          .from('artwork_files')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false });
        if (!isVibeAdmin && userCompanyId) {
          q = q.eq('company_id', userCompanyId);
        } else if (isVibeAdmin && companyFilter !== 'all') {
          q = q.eq('company_id', companyFilter);
        }
        return q;
      };

      const PAGE_SIZE = 1000;
      const firstPage = await buildArtworkBaseQuery().range(0, PAGE_SIZE - 1);
      let artworkData: any[] = firstPage.data ?? [];
      const totalCount = firstPage.count ?? artworkData.length;

      if (totalCount > PAGE_SIZE) {
        const pagePromises: Promise<any>[] = [];
        for (let from = PAGE_SIZE; from < totalCount; from += PAGE_SIZE) {
          pagePromises.push(
            Promise.resolve(buildArtworkBaseQuery().range(from, from + PAGE_SIZE - 1))
          );
        }
        const pages = await Promise.all(pagePromises);
        for (const p of pages) {
          if (p.data) artworkData = artworkData.concat(p.data);
        }
      }

      // Customer-supplied art belongs to the Customer Art tab only. A customer file
      // still needs action until someone at VibePKG has opened it AND a vibe proof
      // exists for the same company + SKU; that count drives the blue dot on the
      // tab. Then drop customer files entirely from the Vibe Proofs data set.
      const proofKeys = new Set(
        artworkData
          .filter(a => a.artwork_type !== 'customer')
          .map(a => `${a.company_id}|${a.sku}`)
      );
      const pendingCustomerCount = artworkData.filter(
        a => a.artwork_type === 'customer' && !a.opened_at
      ).length;
      setCustomerPendingCount(pendingCustomerCount);
      artworkData = artworkData.filter(a => a.artwork_type !== 'customer');

      // Populate the flat artwork list used by the "All Artwork" tab.
      if (!selectedProduct) {
        setArtworkFiles(artworkData);
      }

      
      const counts: Record<string, { total: number; approved: number; pending: number }> = {};
      // Also track first available thumbnail per SKU
      const skuThumbnails: Record<string, string | null> = {};
      const skuPdfUrls: Record<string, string> = {};
      
      artworkData?.forEach(art => {
        if (!counts[art.sku]) {
          counts[art.sku] = { total: 0, approved: 0, pending: 0 };
        }
        counts[art.sku].total++;
        if (art.is_approved) {
          counts[art.sku].approved++;
        } else if (art.artwork_type !== 'customer') {
          // Customer-supplied art isn't a proof awaiting VibePKG approval.
          counts[art.sku].pending++;
        }

        if (!skuThumbnails[art.sku] || art.is_approved) {
          if (isUsableArtworkPreviewUrl(art.filename, art.preview_url)) {
            skuThumbnails[art.sku] = art.preview_url;
          } else if (art.filename && /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(art.filename)) {
            skuThumbnails[art.sku] = art.artwork_url;
          }
        }
        // Track first PDF URL per SKU as fallback for thumbnail rendering
        if ((!skuPdfUrls[art.sku] || art.is_approved) && art.filename && /\.pdf$/i.test(art.filename)) {
          skuPdfUrls[art.sku] = art.artwork_url;
        }
      });
      setArtworkCounts(counts);
      setSkuArtworkThumbnails(skuThumbnails);
      setSkuPdfArtworkUrls(skuPdfUrls);
      
      // Calculate template status and total artwork count based on product artwork
      const templateStatusMap: Record<string, ArtworkStatus> = {};
      const templateArtCountMap: Record<string, number> = {};
      
      templatesData?.forEach(template => {
        const templateProducts = filteredProductsData.filter(p => p.template_id === template.id);
        const templateSkus = templateProducts.map(p => p.item_id).filter(Boolean) as string[];
        
        let hasApproved = false;
        let hasPending = false;
        let totalArtCount = 0;
        
        templateSkus.forEach(sku => {
          if (counts[sku]) {
            if (counts[sku].approved > 0) hasApproved = true;
            if (counts[sku].pending > 0) hasPending = true;
            totalArtCount += counts[sku].total;
          }
        });
        
        // Store the total artwork count for the template
        templateArtCountMap[template.id] = totalArtCount;
        
        if (hasApproved && !hasPending) {
          templateStatusMap[template.id] = 'approved';
        } else if (hasPending) {
          templateStatusMap[template.id] = 'pending';
        } else {
          templateStatusMap[template.id] = 'no_art';
        }
      });
      setTemplateStatus(templateStatusMap);
      setTemplateArtworkCounts(templateArtCountMap);
      
      // Build derived thumbnails from the first available interior proof/artwork
      const derivedThumbs: Record<string, string> = {};
      templatesData?.forEach(template => {
        const templateProducts = filteredProductsData.filter(p => p.template_id === template.id);
        const templateSkus = templateProducts.map(p => p.item_id).filter(Boolean) as string[];

        for (const sku of templateSkus) {
          if (skuThumbnails[sku]) {
            derivedThumbs[template.id] = skuThumbnails[sku]!;
            break;
          }
        }

        if (!derivedThumbs[template.id]) {
          for (const prod of templateProducts) {
            if (prod.image_url) {
              derivedThumbs[template.id] = prod.image_url;
              break;
            }
          }
        }
      });
      setTemplateDerivedThumbnails(derivedThumbs);

      setTemplates(templatesData || []);

      setCached<TemplateSnapshot>(templateCacheKey, {
        templateProductTypes: productTypesByTemplate,
        brandCounts: countsByBrand,
        singleProducts: singleProds,
        customerPendingCount: pendingCustomerCount,
        artworkFiles: artworkData,
        artworkCounts: counts,
        skuThumbnails,
        skuPdfUrls,
        templateStatus: templateStatusMap,
        templateArtworkCounts: templateArtCountMap,
        derivedThumbs,
        templates: templatesData || [],
      });
    } catch (error) {
      console.error('Error fetching templates:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchProductsForTemplate = async () => {
    if (!selectedTemplate) return;
    
    try {
      let query = supabase
        .from('products')
        .select('id, name, item_id, template_id, company_id, image_url, description, proof_notified_at')
        .eq('template_id', selectedTemplate.id)
        .order('name');
      
      if (!isVibeAdmin && userCompanyId) {
        query = query.eq('company_id', userCompanyId);
      } else if (isVibeAdmin && companyFilter !== 'all') {
        query = query.eq('company_id', companyFilter);
      }
      
      const { data } = await query;
      let filteredData = data || [];
      
      if (stateFilter !== 'all') {
        const { data: stateProducts } = await supabase
          .from('product_states')
          .select('product_id')
          .eq('state', stateFilter);
        const stateProductIds = new Set(stateProducts?.map(sp => sp.product_id) || []);
        filteredData = filteredData.filter(p => stateProductIds.has(p.id));
      }
      
      setProducts(filteredData);
    } catch (error) {
      console.error('Error fetching products:', error);
    }
  };

  const fetchArtworkForProduct = async (product = selectedProduct) => {
    if (!product?.item_id) {
      setProductArtworkLoading(false);
      return;
    }
    const requestProductId = product.id;
    setProductArtworkLoading(true);
    
    try {
      let query = supabase
        .from('artwork_files')
        .select('*')
        .eq('sku', product.item_id)
        .or('artwork_type.is.null,artwork_type.neq.customer')
        .order('created_at', { ascending: false });
      
      if (statusFilter === 'approved') {
        query = query.eq('is_approved', true);
      } else if (statusFilter === 'pending') {
        query = query.eq('is_approved', false);
      }
      
      const { data } = await query;
      if (selectedProductIdRef.current === requestProductId) {
        setArtworkFiles(data || []);
      }
    } catch (error) {
      console.error('Error fetching artwork:', error);
    } finally {
      if (selectedProductIdRef.current === requestProductId) {
        setProductArtworkLoading(false);
      }
    }
  };

  const fetchAllArtwork = async () => {
    try {
      let query = supabase
        .from('artwork_files')
        .select('*')
        .or('artwork_type.is.null,artwork_type.neq.customer')
        .order('created_at', { ascending: false })
        .limit(50000);

      if (!isVibeAdmin && userCompanyId) {
        query = query.eq('company_id', userCompanyId);
      } else if (isVibeAdmin && companyFilter !== 'all') {
        query = query.eq('company_id', companyFilter);
      }

      const { data } = await query;
      if (!selectedProduct) {
        setArtworkFiles(data || []);
      }
    } catch (error) {
      console.error('Error fetching artwork:', error);
    }
  };

  const fetchRejectedArtwork = async () => {
    try {
      let query = supabase
        .from('rejected_artwork_files')
        .select('*')
        .order('rejected_at', { ascending: false });

      if (!isVibeAdmin && userCompanyId) {
        query = query.eq('company_id', userCompanyId);
      } else if (isVibeAdmin && companyFilter !== 'all') {
        query = query.eq('company_id', companyFilter);
      }

      const { data } = await query;
      setRejectedFiles(data || []);
    } catch (error) {
      console.error('Error fetching rejected artwork:', error);
    }
  };

  const handleUploadSuccess = () => {
    fetchAllArtwork();
    fetchTemplates();
    if (selectedProduct) {
      fetchArtworkForProduct();
    }
  };

  const handleApprove = async () => {
    if (!approvalData.printName) {
      toast({
        title: "Missing information",
        description: "Please provide print name",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('artwork_files')
        .update({
          is_approved: true,
          approved_by: user.id,
          approved_at: new Date().toISOString(),
          notes: `Approved by: ${approvalData.printName}\nDate: ${approvalData.date}\n\n${selectedFile?.notes || ''}`
        })
        .eq('id', selectedFile.id);

      if (error) throw error;

      toast({
        title: "Approved",
        description: "Artwork has been approved",
      });
      
      setApprovalDialogOpen(false);
      setApprovalData({
        printName: '',
        signature: '',
        date: new Date().toISOString().split('T')[0]
      });
      fetchArtworkForProduct();
      fetchAllArtwork();
      fetchTemplates();
    } catch (error) {
      console.error('Error approving artwork:', error);
      toast({
        title: "Error",
        description: "Failed to approve artwork",
        variant: "destructive",
      });
    }
  };

  const handleDownload = async (url: string, filename: string) => {
    try {
      await downloadStorageObject('artwork', url, filename);
    } catch (error) {
      console.error('Error downloading file:', error);
      toast({
        title: "Error",
        description: "Failed to download file",
        variant: "destructive",
      });
    }
  };

  const handleDownloadAllAsZip = async (templateId?: string) => {
    setDownloadingZip(true);
    try {
      // Fetch all artwork files for the template or current product view
      let filesToDownload: ArtworkFile[] = [];
      let zipName = "artwork";

      if (templateId && selectedTemplate) {
        // Get all products in this template
        const templateProducts = products.filter(p => p.template_id === templateId);
        const skus = templateProducts.map(p => p.item_id).filter(Boolean) as string[];
        
        if (skus.length === 0) {
          toast({
            title: "No files to download",
            description: "No products with SKUs found in this template",
            variant: "destructive",
          });
          return;
        }

        // Fetch all artwork for these SKUs
        let query = supabase
          .from('artwork_files')
          .select('*')
          .in('sku', skus);
        
        if (!isVibeAdmin && userCompanyId) {
          query = query.eq('company_id', userCompanyId);
        } else if (isVibeAdmin && companyFilter !== 'all') {
          query = query.eq('company_id', companyFilter);
        }

        const { data } = await query;
        filesToDownload = data || [];
        zipName = selectedTemplate.name.replace(/[^a-zA-Z0-9]/g, '_');
      } else if (selectedProduct) {
        // Download all files for current product
        filesToDownload = artworkFiles;
        zipName = (selectedProduct.item_id || selectedProduct.name).replace(/[^a-zA-Z0-9]/g, '_');
      }

      if (filesToDownload.length === 0) {
        toast({
          title: "No files to download",
          description: "No artwork files found to download",
          variant: "destructive",
        });
        return;
      }

      const zip = new JSZip();
      
      // Download each file and add to zip
      for (const file of filesToDownload) {
        try {
          const path = normalizeStorageObjectPath(file.artwork_url, 'artwork');
          const { data: blob, error: dlErr } = await supabase.storage
            .from('artwork')
            .download(path);
          if (dlErr || !blob) throw dlErr ?? new Error('download failed');
          // Organize by SKU in folders
          const folderPath = file.sku ? `${file.sku}/${file.filename}` : file.filename;
          zip.file(folderPath, blob);
        } catch (err) {
          console.error(`Failed to download ${file.filename}:`, err);
        }
      }

      // Generate and download zip
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const downloadUrl = window.URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `${zipName}_artwork.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);

      toast({
        title: "Download complete",
        description: `Downloaded ${filesToDownload.length} artwork file${filesToDownload.length !== 1 ? 's' : ''}`,
      });
    } catch (error) {
      console.error('Error creating zip:', error);
      toast({
        title: "Error",
        description: "Failed to create download archive",
        variant: "destructive",
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleArchive = async (file: ArtworkFile) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error: archiveError } = await supabase
        .from('rejected_artwork_files')
        .insert({
          original_artwork_id: file.id,
          company_id: file.company_id,
          sku: file.sku,
          filename: file.filename,
          artwork_url: file.artwork_url,
          preview_url: file.preview_url,
          notes: file.notes,
          rejection_reason: 'Archived (replaced by newer version)',
          rejected_by: user.id,
          original_created_at: file.created_at
        });

      if (archiveError) throw archiveError;

      const { error: deleteError } = await supabase
        .from('artwork_files')
        .delete()
        .eq('id', file.id);

      if (deleteError) throw deleteError;

      toast({
        title: "Artwork archived",
        description: "Moved to Previous Versions. You can now upload a new version.",
      });

      fetchArtworkForProduct();
      fetchAllArtwork();
      fetchRejectedArtwork();
      fetchTemplates();
    } catch (error) {
      console.error('Error archiving artwork:', error);
      toast({
        title: "Error",
        description: "Failed to archive artwork",
        variant: "destructive",
      });
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      toast({
        title: "Rejection reason required",
        description: "Please provide a reason for rejecting this artwork",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error: archiveError } = await supabase
        .from('rejected_artwork_files')
        .insert({
          original_artwork_id: selectedFile.id,
          company_id: selectedFile.company_id,
          sku: selectedFile.sku,
          filename: selectedFile.filename,
          artwork_url: selectedFile.artwork_url,
          preview_url: selectedFile.preview_url,
          notes: selectedFile.notes,
          rejection_reason: rejectionReason,
          artwork_type: (selectedFile as any).artwork_type ?? 'vibe_proof',
          rejected_by: user.id,
          original_created_at: selectedFile.created_at
        });

      if (archiveError) throw archiveError;

      const { error: deleteError } = await supabase
        .from('artwork_files')
        .delete()
        .eq('id', selectedFile.id);

      if (deleteError) throw deleteError;

      toast({
        title: "Artwork rejected",
        description: "Artwork has been archived and removed from active files",
      });

      setRejectDialogOpen(false);
      setRejectionReason('');
      setSelectedFile(null);
      fetchArtworkForProduct();
      fetchAllArtwork();
      fetchRejectedArtwork();
      fetchTemplates();
    } catch (error) {
      console.error('Error rejecting artwork:', error);
      toast({
        title: "Error",
        description: "Failed to reject artwork",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!selectedFile) return;

    try {
      const artworkPath = selectedFile.artwork_url.split('/artwork/')[1];
      if (artworkPath) {
        await supabase.storage.from('artwork').remove([artworkPath]);
      }

      if (selectedFile.preview_url) {
        const previewPath = selectedFile.preview_url.split('/artwork/')[1];
        if (previewPath) {
          await supabase.storage.from('artwork').remove([previewPath]);
        }
      }

      const { error } = await supabase
        .from('artwork_files')
        .delete()
        .eq('id', selectedFile.id);

      if (error) throw error;

      setDeleteDialogOpen(false);
      setSelectedFile(null);

      toast({
        title: "Deleted",
        description: "Artwork file has been deleted",
      });

      fetchArtworkForProduct();
      fetchAllArtwork();
      fetchTemplates();
    } catch (error) {
      console.error('Error deleting artwork:', error);
      toast({
        title: "Error",
        description: "Failed to delete artwork. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleEditThumbnail = async () => {
    if (!selectedFile) {
      toast({
        title: "Missing file",
        description: "Please select an artwork file",
        variant: "destructive",
      });
      return;
    }

    try {
      let publicUrl: string;

      if (newThumbnailFile) {
        const fileExt = newThumbnailFile.name.split('.').pop();
        const fileName = buildManualArtworkPreviewPath(selectedFile.sku, fileExt);

        const { error: uploadError } = await supabase.storage
          .from('artwork')
          .upload(fileName, newThumbnailFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl: uploadedUrl } } = supabase.storage
          .from('artwork')
          .getPublicUrl(fileName);

        publicUrl = uploadedUrl;
      } else {
        publicUrl = await createFlatArtworkPreviewFromArtwork({
          artworkUrl: selectedFile.artwork_url,
          filename: selectedFile.filename,
          sku: selectedFile.sku,
          contextLabel: selectedFile.filename,
        });
      }

      const { error: updateError } = await supabase
        .from('artwork_files')
        .update({ preview_url: publicUrl })
        .eq('id', selectedFile.id);

      if (updateError) throw updateError;

      toast({
        title: "Success",
        description: newThumbnailFile
          ? "Thumbnail updated successfully"
          : "Flat proof preview generated successfully",
      });

      setEditThumbnailDialogOpen(false);
      setNewThumbnailFile(null);
      fetchArtworkForProduct();
      fetchAllArtwork();
    } catch (error) {
      console.error('Error updating thumbnail:', error);
      toast({
        title: "Update failed",
        description: "Failed to update thumbnail",
        variant: "destructive",
      });
    }
  };

  const handleSelectProduct = (product: Product) => {
    selectedProductIdRef.current = product.id;
    setArtworkFiles([]);
    setSelectedFile(null);
    setPreviewDialogOpen(false);
    setProductArtworkLoading(true);
    setSelectedProduct(product);
  };

  // Email deep links: /artwork?sku=XXX opens that product's Vibe Proofs directly.
  const deepLinkedSkuRef = useRef<string | null>(null);
  useEffect(() => {
    const sku = searchParams.get('sku');
    if (!sku || searchParams.get('tab') === 'customer' || isVibeAdmin === null) return;
    if (deepLinkedSkuRef.current === sku) return;
    deepLinkedSkuRef.current = sku;
    (async () => {
      let q = supabase.from('products').select('*').eq('item_id', sku).limit(1);
      if (!isVibeAdmin && userCompanyId) q = q.eq('company_id', userCompanyId);
      const { data } = await q;
      if (data?.[0]) handleSelectProduct(data[0] as any);
    })();
  }, [searchParams, isVibeAdmin, userCompanyId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBack = () => {
    if (selectedProduct) {
      selectedProductIdRef.current = null;
      setSelectedProduct(null);
      setArtworkFiles([]);
      setSelectedFile(null);
      setPreviewDialogOpen(false);
      setProductArtworkLoading(false);
    } else if (selectedTemplate) {
      setSelectedTemplate(null);
      setProducts([]);
    } else if (showingSingleProducts) {
      setShowingSingleProducts(false);
    }
  };

  const getProductArtworkCount = (sku: string | null) => {
    if (!sku) return { total: 0, approved: 0, pending: 0 };
    return artworkCounts[sku] || { total: 0, approved: 0, pending: 0 };
  };
  
  const getProductArtworkStatus = (sku: string | null): ArtworkStatus => {
    if (!sku) return 'no_art';
    const counts = artworkCounts[sku];
    if (!counts || counts.total === 0) return 'no_art';
    if (counts.approved > 0 && counts.pending === 0) return 'approved';
    return 'pending';
  };
  
  const getStatusBadge = (status: ArtworkStatus) => {
    switch (status) {
      case 'approved':
        return (
          <Badge className="bg-success text-success-foreground border-0">
            <CheckCircle className="h-3 w-3 mr-1" />
            Approved
          </Badge>
        );
      case 'pending':
        return (
          <Badge variant="secondary" className="bg-warning text-warning-foreground border-0">
            <Clock className="h-3 w-3 mr-1" />
            Proof Pending Approval
          </Badge>
        );
      case 'no_art':
        return (
          <Badge variant="outline" className="bg-muted/50 text-muted-foreground border-muted-foreground/30">
            <ImageIcon className="h-3 w-3 mr-1" />
            No Art
          </Badge>
        );
    }
  };

  const getDisplayName = (productName: string) => {
    if (!selectedTemplate) return productName;
    const prefix = `${selectedTemplate.name} - `;
    if (productName.startsWith(prefix)) {
      return productName.substring(prefix.length);
    }
    return productName;
  };

  const getTemplateDisplayThumbnail = (template: ProductTemplate) => {
    if (templateDerivedThumbnails[template.id]) {
      return templateDerivedThumbnails[template.id];
    }

    if (template.thumbnail_url && !isLegacyGeneratedTemplateMockupUrl(template.thumbnail_url)) {
      return template.thumbnail_url;
    }

    return null;
  };

  const openProofRecipients = async () => {
    if (!selectedProduct) return;
    setProofRecipientsOpen(true);
    setProofRecipientsLoading(true);
    setProofRecipientsError("");
    setProofRecipientEmails([]);
    setSelectedProofEmails([]);
    try {
      const { data, error } = await supabase.functions.invoke('send-proof-notification', {
        body: { product_id: selectedProduct.id, action: 'list_recipients' },
      });
      if (error) {
        const details = await error.context?.json?.().catch(() => null);
        throw new Error(details?.error || error.message);
      }
      if (data?.error) throw new Error(data.error);
      setProofRecipientEmails(data?.recipients ?? []);
    } catch (e) {
      setProofRecipientsError((e as Error).message || "Could not load recipients");
    } finally {
      setProofRecipientsLoading(false);
    }
  };

  // The server checks the selection against this product's company before sending.
  const handleNotifyCustomer = async () => {
    if (!selectedProduct || notifyingCustomer || selectedProofEmails.length === 0) return;
    setNotifyingCustomer(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-proof-notification', {
        body: { product_id: selectedProduct.id, action: 'send', recipient_emails: selectedProofEmails },
      });
      if (error) {
        const details = await error.context?.json?.().catch(() => null);
        throw new Error(details?.error || error.message);
      }
      if (data?.error) throw new Error(data.error);
      setProofRecipientsOpen(false);
      const sentAt = new Date().toISOString();
      setSelectedProduct((prev) => (prev ? { ...prev, proof_notified_at: sentAt } : prev));
      toast({
        title: "Customer notified",
        description: `Proof review email sent to ${data?.recipients ?? 0} recipient${data?.recipients === 1 ? "" : "s"}.`,
      });
    } catch (e) {
      console.error('Proof notification failed:', e);
      toast({
        title: "Could not notify customer",
        description: (e as Error)?.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setNotifyingCustomer(false);
    }
  };

  // Get all artwork stats
  const totalArtwork = Object.values(artworkCounts).reduce((sum, c) => sum + c.total, 0);
  const approvedArtwork = Object.values(artworkCounts).reduce((sum, c) => sum + c.approved, 0);
  const pendingArtwork = Object.values(artworkCounts).reduce((sum, c) => sum + c.pending, 0);

  if (loading || companyCtxLoading || isVibeAdmin === null) {
    return <div className="p-6">Loading...</div>;
  }

  // Customer-side safety: if no active company is selected, prompt the user.
  if (!isVibeAdmin && !userCompanyId) {
    return (
      <div className="p-6">
        <Card className="p-6">
          <p className="font-medium">Select a company to view artwork</p>
          <p className="text-sm text-muted-foreground mt-1">
            Use the company switcher in the sidebar, then come back to the Artwork page.
          </p>
        </Card>
      </div>
    );
  }

  // PRODUCT ARTWORK VIEW
  if (selectedProduct) {
    return (
      <div className="space-y-6">
        <Dialog open={proofRecipientsOpen} onOpenChange={(open) => { if (!notifyingCustomer) setProofRecipientsOpen(open); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Notify customer</DialogTitle>
              <DialogDescription>Proofs ready: {getDisplayName(selectedProduct.name)}</DialogDescription>
            </DialogHeader>
            {proofRecipientsLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading recipients…</p>
            ) : proofRecipientsError ? (
              <div className="space-y-3"><p role="alert" className="text-sm text-destructive">{proofRecipientsError}</p><Button variant="outline" onClick={openProofRecipients}>Try again</Button></div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-3">
                <Label>Recipients</Label>
                {proofRecipientEmails.map((email) => (
                  <label key={email} className="flex items-start gap-3 text-sm cursor-pointer">
                    <Checkbox aria-label={email} checked={selectedProofEmails.includes(email)} disabled={notifyingCustomer} onCheckedChange={(checked) => setSelectedProofEmails((prev) => checked === true ? [...prev, email] : prev.filter((value) => value !== email))} />
                    <span className="break-all">{email}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={notifyingCustomer} onClick={() => setProofRecipientsOpen(false)}>Cancel</Button>
              <Button onClick={handleNotifyCustomer} disabled={notifyingCustomer || proofRecipientsLoading || !!proofRecipientsError || selectedProofEmails.length === 0}>
                {notifyingCustomer ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Mail className="h-4 w-4 mr-2" />}
                Send email{selectedProofEmails.length > 0 ? ` (${selectedProofEmails.length})` : ''}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={handleBack}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{getDisplayName(selectedProduct.name)}</h1>
              <p className="text-sm text-muted-foreground font-mono">
                SKU: {selectedProduct.item_id || 'No SKU'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {/* Download All as ZIP for this product */}
            {artworkFiles.length > 0 && (
              <Button 
                variant="outline" 
                onClick={() => handleDownloadAllAsZip()}
                disabled={downloadingZip}
              >
                {downloadingZip ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <FileArchive className="h-4 w-4 mr-2" />
                )}
                Download All
              </Button>
            )}
            {isVibeAdmin && (
              <Button
                variant="outline"
                onClick={openProofRecipients}
                disabled={notifyingCustomer || artworkFiles.length === 0}
                title={artworkFiles.length === 0 ? "Upload a proof first" : "Email the customer that proofs are ready to review"}
              >
                {notifyingCustomer ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4 mr-2" />
                )}
                Notify customer
              </Button>
            )}
            {isVibeAdmin && (
              <Button onClick={() => setUploadDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                 Add Art
              </Button>
            )}
          </div>
        </div>

        {/* Customer spec notes (staff only) + last proof notification */}
        {isVibeAdmin && (selectedProduct.description || selectedProduct.proof_notified_at) && (
          <Card className="p-4 space-y-1">
            {selectedProduct.description && (
              <p className="text-sm whitespace-pre-wrap">
                <span className="font-medium">Customer specs / notes: </span>
                {selectedProduct.description}
              </p>
            )}
            {selectedProduct.proof_notified_at && (
              <p className="text-xs text-muted-foreground">
                Customer last notified about proofs: {new Date(selectedProduct.proof_notified_at).toLocaleString()}
              </p>
            )}
          </Card>
        )}

        {/* Status Filter */}
        <div className="flex gap-4">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending Review</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Artwork Grid */}
        {productArtworkLoading ? (
          <Card className="p-12 text-center">
            <Loader2 className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4 animate-spin" />
            <p className="font-medium mb-2">Loading artwork files</p>
            <p className="text-sm text-muted-foreground">Fetching files for this SKU...</p>
          </Card>
        ) : artworkFiles.length === 0 ? (
          <Card className="p-12 text-center">
            <ImageIcon className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <p className="font-medium mb-2">No artwork files</p>
            <p className="text-sm text-muted-foreground mb-4">
              {isVibeAdmin ? "Add artwork to this product to get started" : "No artwork files have been uploaded for this product yet"}
            </p>
            {isVibeAdmin && (
              <Button onClick={() => setUploadDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Art
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {artworkFiles.map((file) => (
              <Card key={file.id} className="overflow-hidden hover:border-foreground/25 transition-colors group">
                <div 
                  className="relative w-full aspect-square bg-muted overflow-hidden cursor-pointer"
                  onClick={() => {
                    setSelectedFile(file);
                    setPreviewDialogOpen(true);
                  }}
                >
                  {(() => {
                    const thumbnail = getArtworkThumbnail(file);
                    if (thumbnail.type === 'image' && thumbnail.src) {
                      return (
                        <SignedImage 
                          src={thumbnail.src} 
                          alt={file.sku}
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                        />
                      );
                    } else if (thumbnail.type === 'pdf') {
                      return (
                        <PdfThumbnail 
                          pdfUrl={file.artwork_url} 
                          alt={file.sku}
                          className="w-full h-full object-cover"
                        />
                      );
                    } else {
                      return (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-muted/50">
                          <FileCode className="h-12 w-12 text-muted-foreground mb-2" />
                          <Badge variant="secondary" className="text-xs">
                            {thumbnail.label} File
                          </Badge>
                          <span className="text-xs text-muted-foreground mt-1">Click to view</span>
                        </div>
                      );
                    }
                  })()}
                  {/* Quick download button overlay */}
                  <Button
                    variant="secondary"
                    size="sm"
                    className="absolute bottom-2 right-2 h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(file.artwork_url, file.filename);
                    }}
                    title="Download"
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="absolute top-2 right-2 h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFile(file);
                      setEditThumbnailDialogOpen(true);
                    }}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  
                  <div className="absolute top-2 left-2">
                    {file.is_approved ? (
                      <Badge className="bg-success text-success-foreground border-0">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Approved
                      </Badge>
                    ) : file.artwork_type === 'customer' ? (
                      <Badge variant="secondary" className="bg-info/90 text-info-foreground border-0">
                        Customer Art
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="bg-warning/90 text-warning-foreground border-0">
                        <Clock className="h-3 w-3 mr-1" />
                        Pending
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h3 className="font-semibold text-base truncate" title={file.filename}>
                      {file.filename}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{new Date(file.created_at).toLocaleDateString()}</span>
                    {file.is_approved && file.approved_at && (
                      <span className="text-success">
                        ✓ {new Date(file.approved_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2 pt-2 border-t">
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setSelectedFile(file);
                        setPreviewDialogOpen(true);
                      }}
                    >
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="flex-1"
                      onClick={() => handleDownload(file.artwork_url, file.filename)}
                    >
                      <Download className="h-4 w-4 mr-1" />
                      Download
                    </Button>
                  </div>

                  {/* Customers and admins can approve/reject on Vibe Proofs */}
                  {!file.is_approved && (
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="flex-1 text-success hover:text-success hover:bg-green-50"
                        onClick={() => {
                          setSelectedFile(file);
                          setApprovalDialogOpen(true);
                        }}
                      >
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Approve
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        className="flex-1 text-danger hover:text-danger hover:bg-red-50"
                        onClick={() => {
                          setSelectedFile(file);
                          setRejectDialogOpen(true);
                        }}
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        Reject
                      </Button>
                    </div>
                  )}

                  {/* Archive button - vibe admin can archive any file (approved or pending) */}
                  {isVibeAdmin && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="w-full text-warning hover:text-warning hover:bg-amber-50"
                      onClick={(e) => {
                        e.stopPropagation();
                        console.log('Archive button clicked, file:', file.id);
                        setArchiveTarget(file);
                        setArchiveDialogOpen(true);
                      }}
                    >
                      <FileArchive className="h-4 w-4 mr-1" />
                      Archive
                    </Button>
                  )}


                  {/* Only vibe admins can delete */}
                  {!file.is_approved && isVibeAdmin && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="w-full text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        setSelectedFile(file);
                        setDeleteDialogOpen(true);
                      }}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Delete
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Rejected files for this SKU (deduped) */}
        {(() => {
          const skuRejected = rejectedFiles.filter((f: any) => f.sku === selectedProduct.item_id);
          const seen = new Set<string>();
          const deduped = skuRejected.filter((f: any) => {
            const key = String(f.original_artwork_id || f.filename || f.id);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          if (deduped.length === 0) return null;
          return (
            <Card className="p-4 border-destructive/30 bg-destructive/5">
              <div className="flex items-center gap-2 mb-3">
                <XCircle className="h-4 w-4 text-destructive" />
                <h3 className="font-semibold text-sm">Rejected Files</h3>
                <Badge variant="destructive" className="text-xs">{deduped.length}</Badge>
              </div>
              <div className="space-y-2">
                {deduped.map((f: any) => (
                  <div key={f.id} className="flex items-center justify-between gap-3 p-2 rounded bg-background border text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate" title={f.filename}>{f.filename}</div>
                      <div className="text-xs text-muted-foreground">
                        Rejected {new Date(f.rejected_at).toLocaleDateString()}
                        {f.rejection_reason ? ` — ${f.rejection_reason}` : ''}
                      </div>
                    </div>
                    {f.artwork_url && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDownload(f.artwork_url, f.filename)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          );
        })()}


        {/* Add Artwork Dialog - pre-filled with product, defaults to vibe_proof */}
        <AddArtworkDialog
          open={uploadDialogOpen}
          onOpenChange={setUploadDialogOpen}
          onSuccess={handleUploadSuccess}
          defaultProductId={selectedProduct.id}
          defaultSku={selectedProduct.item_id || ''}
          defaultCompanyId={selectedProduct.company_id}
          defaultArtworkType="vibe_proof"
        />

        {/* Artwork Viewer Dialog */}
        <ArtworkViewerDialog
          open={previewDialogOpen}
          onOpenChange={setPreviewDialogOpen}
          file={selectedFile}
          onDownload={handleDownload}
        />

        {/* Approval Dialog */}
        <Dialog open={approvalDialogOpen} onOpenChange={setApprovalDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Approve Artwork</DialogTitle>
              <DialogDescription>
                Please provide your approval details for {selectedFile?.filename}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="printName">Print Name *</Label>
                <Input
                  id="printName"
                  value={approvalData.printName}
                  onChange={(e) => setApprovalData({...approvalData, printName: e.target.value})}
                  placeholder="Enter your full name"
                />
              </div>
              <div>
                <Label htmlFor="approvalDate">Date</Label>
                <Input
                  id="approvalDate"
                  type="date"
                  value={approvalData.date}
                  onChange={(e) => setApprovalData({...approvalData, date: e.target.value})}
                />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleApprove} className="flex-1">Approve Artwork</Button>
                <Button variant="outline" onClick={() => setApprovalDialogOpen(false)} className="flex-1">Cancel</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit Thumbnail Dialog */}
        <Dialog open={editThumbnailDialogOpen} onOpenChange={setEditThumbnailDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Thumbnail</DialogTitle>
              <DialogDescription>
                Upload a replacement thumbnail, or auto-generate a clean flat proof preview from {selectedFile?.filename}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {selectedFile?.preview_url && (
                <div>
                  <Label>Current Thumbnail</Label>
                  <SignedImage src={selectedFile.preview_url} alt="Current thumbnail" className="w-full h-48 object-cover rounded border mt-2" />
                </div>
              )}
              <div>
                <Label htmlFor="newThumbnail">Replacement Thumbnail Image</Label>
                <Input id="newThumbnail" type="file" accept="image/*" onChange={(e) => setNewThumbnailFile(e.target.files?.[0] || null)} className="mt-2" />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleEditThumbnail} className="flex-1" disabled={!selectedFile}>
                  {newThumbnailFile ? 'Update Thumbnail' : 'Auto-Generate Flat Proof'}
                </Button>
                <Button variant="outline" onClick={() => { setEditThumbnailDialogOpen(false); setNewThumbnailFile(null); }} className="flex-1">Cancel</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Rejection Dialog */}
        <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject Artwork</DialogTitle>
              <DialogDescription>Please provide a reason for rejecting {selectedFile?.filename}.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="rejectionReason">Rejection Reason *</Label>
                <Textarea id="rejectionReason" value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} placeholder="Explain why this artwork is being rejected..." rows={4} className="mt-2" />
              </div>
              <div className="flex gap-2">
                <Button onClick={handleReject} className="flex-1" variant="destructive" disabled={!rejectionReason.trim()}>Reject & Archive</Button>
                <Button variant="outline" onClick={() => { setRejectDialogOpen(false); setRejectionReason(''); }} className="flex-1">Cancel</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Artwork</DialogTitle>
              <DialogDescription>Are you sure you want to permanently delete {selectedFile?.filename}? This action cannot be undone.</DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Button onClick={handleDelete} className="flex-1" variant="destructive">Delete Permanently</Button>
              <Button variant="outline" onClick={() => { setDeleteDialogOpen(false); setSelectedFile(null); }} className="flex-1">Cancel</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Archive Confirmation Dialog */}
        <Dialog
          open={archiveDialogOpen}
          onOpenChange={(open) => {
            setArchiveDialogOpen(open);
            if (!open) {
              setArchiveTarget(null);
            }
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Archive this artwork?</DialogTitle>
              <DialogDescription>
                This will move the artwork to Previous Versions. You can then upload a newer version for this SKU.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setArchiveDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="default"
                onClick={() => {
                  if (archiveTarget) {
                    handleArchive(archiveTarget);
                  }
                  setArchiveDialogOpen(false);
                  setArchiveTarget(null);
                }}
              >
                Archive
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // PRODUCTS LIST VIEW (when template is selected OR showing single products)
  if (selectedTemplate || showingSingleProducts) {
    const displayProducts = showingSingleProducts ? singleProducts : products;
    const filteredProducts = displayProducts.filter(product =>
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (product.item_id && product.item_id.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={handleBack}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">
                {showingSingleProducts ? 'Single Products' : selectedTemplate?.name}
              </h1>
              <p className="text-sm text-muted-foreground">
                {filteredProducts.length} product{filteredProducts.length !== 1 ? 's' : ''} {showingSingleProducts ? '(no template)' : 'in this template'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {/* Download All as ZIP button - show for templates with artwork */}
            {selectedTemplate && templateArtworkCounts[selectedTemplate.id] > 0 && (
              <Button 
                variant="outline" 
                onClick={() => handleDownloadAllAsZip(selectedTemplate.id)}
                disabled={downloadingZip}
              >
                {downloadingZip ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <FileArchive className="h-4 w-4 mr-2" />
                )}
                Download All
              </Button>
            )}
            {isVibeAdmin && (
              <Button onClick={() => setUploadDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Art
              </Button>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="flex gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Popover open={statePopoverOpen2} onOpenChange={setStatePopoverOpen2}>
            <PopoverTrigger asChild>
              <Button variant="outline" role="combobox" className="w-full sm:w-48 justify-between font-normal">
                {stateFilter === 'all' ? 'All States' : stateFilter}
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-48 p-0">
              <Command>
                <CommandInput placeholder="Type state..." />
                <CommandList>
                  <CommandEmpty>No state found.</CommandEmpty>
                  <CommandGroup>
                    <CommandItem value="all" onSelect={() => { setStateFilter('all'); setStatePopoverOpen2(false); }}>
                      <Check className={cn("mr-2 h-4 w-4", stateFilter === 'all' ? "opacity-100" : "opacity-0")} />
                      All States
                    </CommandItem>
                    {US_STATES.map((state) => (
                      <CommandItem key={state} value={state} onSelect={() => { setStateFilter(state); setStatePopoverOpen2(false); }}>
                        <Check className={cn("mr-2 h-4 w-4", stateFilter === state ? "opacity-100" : "opacity-0")} />
                        {state}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          <div className="flex items-center border rounded-lg p-1 bg-muted/30">
            <Button variant={viewMode === "grid" ? "secondary" : "ghost"} size="sm" className="h-8" onClick={() => setViewMode("grid")}>
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button variant={viewMode === "list" ? "secondary" : "ghost"} size="sm" className="h-8" onClick={() => setViewMode("list")}>
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Products Grid/List */}
        {filteredProducts.length === 0 ? (
          <Card className="p-12 text-center">
            <Package className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
            <p className="font-medium mb-2">No products found</p>
            <p className="text-sm text-muted-foreground">
              {searchQuery ? 'Try adjusting your search' : 'No products in this template'}
            </p>
          </Card>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredProducts.map((product) => {
              const artCount = getProductArtworkCount(product.item_id);
              const status = getProductArtworkStatus(product.item_id);
              return (
                <Card
                  key={product.id}
                  className="group cursor-pointer overflow-hidden transition-all hover:border-foreground/25"
                  onClick={() => handleSelectProduct(product)}
                >
                  <div className="aspect-square bg-muted/40 flex items-center justify-center relative">
                    {/* Priority: artwork thumbnail > PDF thumbnail > product image > package icon */}
                    {skuArtworkThumbnails[product.item_id || ''] ? (
                      <SignedImage 
                        src={skuArtworkThumbnails[product.item_id || '']!} 
                        alt={product.name} 
                        className="w-full h-full object-cover"
                      />
                    ) : skuPdfArtworkUrls[product.item_id || ''] ? (
                      <PdfThumbnail 
                        pdfUrl={skuPdfArtworkUrls[product.item_id || '']} 
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    ) : product.image_url ? (
                      <SignedImage src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="h-16 w-16 text-muted-foreground/30" />
                    )}
                    
                    {/* Status badge */}
                    <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                      {getStatusBadge(status)}
                      {product.item_id && rejectedCountsBySku[product.item_id] > 0 && (
                        <Badge className="bg-destructive text-destructive-foreground border-0">
                          <XCircle className="h-3 w-3 mr-1" />
                          {rejectedCountsBySku[product.item_id]} Rejected
                        </Badge>
                      )}
                    </div>
                    
                    {/* Artwork count badge */}
                    {artCount.total > 0 && (
                      <div className="absolute top-2 right-2">
                        <Badge variant="secondary" className="bg-background/90 backdrop-blur-sm">
                          <ImageIcon className="h-3 w-3 mr-1" />
                          {artCount.total}
                        </Badge>
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h3 className="font-medium text-sm truncate">{getDisplayName(product.name)}</h3>
                    <p className="text-xs text-muted-foreground font-mono">{product.item_id || 'No SKU'}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="bg-muted/50 border-b px-4 py-3">
              <div className="grid grid-cols-12 gap-4 text-xs font-medium text-muted-foreground uppercase">
                <div className="col-span-1"></div>
                <div className="col-span-4">Product</div>
                <div className="col-span-3">SKU</div>
                <div className="col-span-2">Art Files</div>
                <div className="col-span-2">Status</div>
              </div>
            </div>
            <div className="divide-y">
              {filteredProducts.map((product) => {
                const artCount = getProductArtworkCount(product.item_id);
                return (
                  <div
                    key={product.id}
                    className="grid grid-cols-12 gap-4 px-4 py-3 hover:bg-accent/30 transition-colors cursor-pointer items-center"
                    onClick={() => handleSelectProduct(product)}
                  >
                    <div className="col-span-1">
                      {/* Priority: artwork thumbnail > PDF thumbnail > product image > package icon */}
                      {skuArtworkThumbnails[product.item_id || ''] ? (
                        <SignedImage 
                          src={skuArtworkThumbnails[product.item_id || '']!} 
                          alt={product.name} 
                          className="w-10 h-10 rounded object-cover"
                        />
                      ) : skuPdfArtworkUrls[product.item_id || ''] ? (
                        <PdfThumbnail 
                          pdfUrl={skuPdfArtworkUrls[product.item_id || '']} 
                          alt={product.name}
                          className="w-10 h-10 rounded object-cover"
                          maxWidth={80}
                        />
                      ) : product.image_url ? (
                        <SignedImage src={product.image_url} alt={product.name} className="w-10 h-10 rounded object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                          <Package className="h-5 w-5 text-muted-foreground/50" />
                        </div>
                      )}
                    </div>
                    <div className="col-span-4 font-medium text-sm truncate">{getDisplayName(product.name)}</div>
                    <div className="col-span-3 text-sm font-mono text-muted-foreground">{product.item_id || '-'}</div>
                    <div className="col-span-2">
                      {artCount.total > 0 ? (
                        <Badge variant="secondary">{artCount.total} file{artCount.total !== 1 ? 's' : ''}</Badge>
                      ) : (
                        <span className="text-sm text-muted-foreground">-</span>
                      )}
                    </div>
                    <div className="col-span-2 flex flex-col gap-1 items-start">
                      {getStatusBadge(getProductArtworkStatus(product.item_id))}
                      {product.item_id && rejectedCountsBySku[product.item_id] > 0 && (
                        <Badge className="bg-destructive text-destructive-foreground border-0">
                          <XCircle className="h-3 w-3 mr-1" />
                          {rejectedCountsBySku[product.item_id]} Rejected
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Add Artwork Dialog - defaults to vibe_proof */}
        <AddArtworkDialog
          open={uploadDialogOpen}
          onOpenChange={setUploadDialogOpen}
          onSuccess={handleUploadSuccess}
          defaultCompanyId={companyFilter !== 'all' ? companyFilter : undefined}
          defaultArtworkType="vibe_proof"
        />

      </div>
    );
  }

  // TEMPLATE GRID VIEW (default)
  return (
    <div className="space-y-6">
      <PageHeader title="Artwork" />

      {/* Tabs for Vibe Proofs and Customer Art */}
      <Tabs
        defaultValue={searchParams.get("tab") === "customer" ? "customer" : filters.tab}
        onValueChange={(value) => setFilter("tab", value)}
        className="space-y-6"
      >
        <TabsList>
          <TabsTrigger value="proofs" className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4" />
            Vibe Proofs
          </TabsTrigger>
          <TabsTrigger value="customer" className="flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Customer Art
            {customerPendingCount > 0 && (
              <span
                className="h-2 w-2 rounded-full bg-info"
                title={`${customerPendingCount} customer file${customerPendingCount === 1 ? '' : 's'} awaiting proof`}
              />
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="proofs" className="space-y-6">
          {/* Vibe Proofs Header Actions */}
          {isVibeAdmin && (
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setBulkUploadDialogOpen(true)}>
                <FileArchive className="h-4 w-4 mr-2" />
                AI Bulk Upload
              </Button>
              <Button onClick={() => setUploadDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Add Art
              </Button>
            </div>
          )}

      <SummaryStrip
        items={[
          { label: "Files", value: totalArtwork },
          { label: "Approved", value: approvedArtwork, tone: "success" },
          { label: "Pending review", value: pendingArtwork, tone: pendingArtwork > 0 ? "warning" : "muted" },
          { label: "Folders", value: templates.length, tone: "muted" },
        ]}
      />


      <FilterBar search={{ value: searchQuery, onChange: setSearchQuery, placeholder: "Search folders" }}>
        {/* Brand filter: only companies that use brands see this */}
        <BrandSelect
          brands={brands}
          value={brandFilter}
          onChange={setBrandFilter}
          counts={brandCounts}
          onManage={brandCompanyId ? () => setManageBrandsOpen(true) : undefined}
          showWhenEmpty={!!isVibeAdmin}
        />
        <KindSelect config={kindConfig} value={kindFilter} onChange={setKindFilter} />
        {isVibeAdmin && !scopeCompanyId && (
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue placeholder="Company" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Companies</SelectItem>
              {companies.map((company) => (
                <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Popover open={statePopoverOpen} onOpenChange={setStatePopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" role="combobox" className="w-full sm:w-48 justify-between font-normal">
              {stateFilter === 'all' ? 'All States' : stateFilter}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-0">
            <Command>
              <CommandInput placeholder="Type state..." />
              <CommandList>
                <CommandEmpty>No state found.</CommandEmpty>
                <CommandGroup>
                  <CommandItem value="all" onSelect={() => { setStateFilter('all'); setStatePopoverOpen(false); }}>
                    <Check className={cn("mr-2 h-4 w-4", stateFilter === 'all' ? "opacity-100" : "opacity-0")} />
                    All States
                  </CommandItem>
                  {US_STATES.map((state) => (
                    <CommandItem key={state} value={state} onSelect={() => { setStateFilter(state); setStatePopoverOpen(false); }}>
                      <Check className={cn("mr-2 h-4 w-4", stateFilter === state ? "opacity-100" : "opacity-0")} />
                      {state}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </FilterBar>

      {brandCompanyId && (
        <ManageBrandsDialog
          open={manageBrandsOpen}
          onOpenChange={setManageBrandsOpen}
          companyId={brandCompanyId}
          brands={brands}
          onChanged={() => {
            refreshBrands();
            fetchTemplates();
          }}
        />
      )}

      {/* Templates Grid */}
      {templates.length === 0 && singleProducts.length === 0 ? (
        <Card>
          <EmptyState title="No products yet" hint="Artwork is kept per product. Once products exist, their folders appear here." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {/* Single Products (no template) - rendered inline like templates */}
          {singleProducts
            .filter(p =>
              matchesBrand(p.brand_id) && matchesKind(p.product_type) && (
                p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (p.item_id && p.item_id.toLowerCase().includes(searchQuery.toLowerCase()))
              )
            )
            .map((product) => {
              const artCount = getProductArtworkCount(product.item_id);
              const status = getProductArtworkStatus(product.item_id);
              return (
                <Card
                  key={`single-${product.id}`}
                  className="group cursor-pointer overflow-hidden transition-all hover:border-foreground/25"
                  onClick={() => handleSelectProduct(product)}
                >
                  <div className="aspect-square bg-muted/40 flex items-center justify-center relative overflow-hidden">
                    {skuArtworkThumbnails[product.item_id || ''] ? (
                      <SignedImage
                        src={skuArtworkThumbnails[product.item_id || '']!}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    ) : skuPdfArtworkUrls[product.item_id || ''] ? (
                      <PdfThumbnail
                        pdfUrl={skuPdfArtworkUrls[product.item_id || '']}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    ) : product.image_url ? (
                      <SignedImage src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="h-16 w-16 text-muted-foreground/30" />
                    )}

                    <div className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                      {getStatusBadge(status)}
                      {product.item_id && rejectedCountsBySku[product.item_id] > 0 && (
                        <Badge className="bg-destructive text-destructive-foreground border-0">
                          <XCircle className="h-3 w-3 mr-1" />
                          {rejectedCountsBySku[product.item_id]} Rejected
                        </Badge>
                      )}
                    </div>

                    {artCount.total > 0 && (
                      <div className="absolute top-2 right-2">
                        <Badge variant="secondary" className="bg-background/90 backdrop-blur-sm">
                          <ImageIcon className="h-3 w-3 mr-1" />
                          {artCount.total}
                        </Badge>
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <h3 className="font-medium text-sm truncate">{getDisplayName(product.name)}</h3>
                    <p className="text-xs text-muted-foreground font-mono">{product.item_id || 'No SKU'}</p>
                  </div>
                </Card>
              );
            })}

          
          {/* Template Cards */}
          {templates
            .filter(t =>
              matchesBrand(t.brand_id) &&
              matchesAnyKind(t.product_type ? [t.product_type] : (templateProductTypes[t.id]?.length ? templateProductTypes[t.id] : [null])) &&
              t.name.toLowerCase().includes(searchQuery.toLowerCase())
            )
            .map((template) => {
              const templateThumbnail = getTemplateDisplayThumbnail(template);

              return (
            <Card
              key={template.id}
              className="group cursor-pointer overflow-hidden transition-all hover:border-foreground/25"
              onClick={() => setSelectedTemplate(template)}
            >
              <div className="aspect-square bg-muted/40 flex items-center justify-center relative overflow-hidden">
                {templateThumbnail ? (
                  <SignedImage src={templateThumbnail} alt={template.name} className="w-full h-full object-cover" />
                ) : (
                  <Package className="h-16 w-16 text-muted-foreground/30" />
                )}
                {/* Upload thumbnail button */}
                {isVibeAdmin && (
                  <label
                    className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const ext = file.name.split('.').pop();
                          const path = `template-thumbnails/${template.id}-${Date.now()}.${ext}`;
                          const { error: upErr } = await supabase.storage.from('product-images').upload(path, file);
                          if (upErr) throw upErr;
                          const { data: { publicUrl } } = supabase.storage.from('product-images').getPublicUrl(path);
                          const { error: dbErr } = await supabase.from('product_templates').update({ thumbnail_url: publicUrl }).eq('id', template.id);
                          if (dbErr) throw dbErr;
                          toast({ title: "Thumbnail updated" });
                          fetchTemplates();
                        } catch (err) {
                          console.error(err);
                          toast({ title: "Failed to upload thumbnail", variant: "destructive" });
                        }
                      }}
                    />
                    <div className="bg-background/90 backdrop-blur-sm rounded-md p-1.5 hover:bg-background transition-colors">
                      <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  </label>
                )}
                {/* Artwork count badge */}
                <div className="absolute top-2 left-2">
                  <Badge variant="secondary" className="bg-background/90 backdrop-blur-sm">
                    <ImageIcon className="h-3 w-3 mr-1" />
                    {templateArtworkCounts[template.id] || 0} Art Files
                  </Badge>
                </div>
                {/* Status badges (pending + rejected) */}
                <div className="absolute top-2 right-2 flex flex-col items-end gap-1">
                  {templateStatus[template.id] === 'pending' && (
                    <Badge variant="warning" className="bg-warning/90 text-warning-foreground backdrop-blur-sm">
                      <Clock className="h-3 w-3 mr-1" />
                      {(() => {
                        let pendingCount = 0;
                        const skus = products.filter(p => p.template_id === template.id).map(p => p.item_id).filter(Boolean) as string[];
                        skus.forEach(s => { pendingCount += artworkCounts[s]?.pending || 0; });
                        return pendingCount > 1 ? `${pendingCount} Pending` : 'Pending';
                      })()}
                    </Badge>
                  )}
                  {templateRejectedCounts[template.id] > 0 && (
                    <Badge className="bg-destructive/90 text-destructive-foreground border-0 backdrop-blur-sm">
                      <XCircle className="h-3 w-3 mr-1" />
                      {templateRejectedCounts[template.id]} Rejected
                    </Badge>
                  )}
                </div>
              </div>
              <div className="p-3 space-y-1">
                <h3 className="font-medium text-sm leading-snug">{template.name}</h3>
                {brandName(template.brand_id) && (
                  <p className="text-xs text-muted-foreground truncate">{brandName(template.brand_id)}</p>
                )}
                {template.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {template.description.split('\n')[0]}
                  </p>
                )}
              </div>
            </Card>
              );
            })}
        </div>
      )}

      {/* Admin tools */}
      <div className="mt-6 flex flex-wrap gap-2">
        {rejectedFiles.length > 0 && (
          <div
            className="inline-flex items-center gap-2 bg-card border border-destructive/20 rounded-lg px-4 py-2 hover:shadow-md transition-all cursor-pointer"
            onClick={() => navigate('/artwork/rejected')}
          >
            <XCircle className="h-4 w-4 text-destructive" />
            <span className="text-sm font-medium">Rejected Archive</span>
            <Badge variant="destructive" className="text-xs">{rejectedFiles.length}</Badge>
          </div>
        )}
        {isVibeAdmin && (
          <div
            className="inline-flex items-center gap-2 bg-card border border-warning/30 rounded-lg px-4 py-2 hover:shadow-md transition-all cursor-pointer"
            onClick={() => navigate('/artwork/reconcile')}
          >
            <AlertCircle className="h-4 w-4 text-warning" />
            <span className="text-sm font-medium">Reconcile Orphaned Artwork</span>
          </div>
        )}
      </div>

        {/* Add Artwork Dialog - defaults to vibe_proof for this tab */}
        <AddArtworkDialog
          open={uploadDialogOpen}
          onOpenChange={setUploadDialogOpen}
          onSuccess={handleUploadSuccess}
          defaultCompanyId={companyFilter !== 'all' ? companyFilter : undefined}
          defaultArtworkType="vibe_proof"
        />

        {/* Bulk Upload Dialog */}
        <BulkArtworkUploadDialog
          open={bulkUploadDialogOpen}
          onOpenChange={setBulkUploadDialogOpen}
          onSuccess={handleUploadSuccess}
          restrictToCompany={companyFilter !== 'all' ? companyFilter : undefined}
          defaultArtworkType="vibe_proof"
        />
        </TabsContent>

        <TabsContent value="customer">
          <CustomerArtworkTab
            isVibeAdmin={isVibeAdmin}
            userCompanyId={userCompanyId}
            companies={companies}
            companyFilter={companyFilter}
            onCompanyFilterChange={setCompanyFilter}
            onFileOpened={() => setCustomerPendingCount((c) => Math.max(0, c - 1))}
            initialSku={searchParams.get("tab") === "customer" ? searchParams.get("sku") : null}
          />
        </TabsContent>
      </Tabs>

      {/* Archive Confirmation Dialog */}
      <Dialog
        open={archiveDialogOpen}
        onOpenChange={(open) => {
          setArchiveDialogOpen(open);
          if (!open) {
            setArchiveTarget(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Archive this artwork?</DialogTitle>
            <DialogDescription>
              This will move the artwork to Previous Versions. You can then upload a newer version for this SKU.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setArchiveDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="default"
              onClick={() => {
                if (archiveTarget) {
                  handleArchive(archiveTarget);
                }
                setArchiveDialogOpen(false);
                setArchiveTarget(null);
              }}
            >
              Archive
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Artwork;
