import { useState, useEffect } from "react";
import { SalesRepSelect } from "@/components/SalesRepSelect";
import { useParams, useNavigate } from "react-router-dom";
import { BackButton } from "@/components/layout/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Save, Plus, Trash2, Package, Users, Building2, Mail, Phone, MapPin, Upload, FileSpreadsheet, AlertCircle, Loader2, Edit, FileImage, CheckCircle, Clock, Eye, Search, LayoutGrid, List, Layers, Copy, Receipt, UserCircle } from "lucide-react";
import { CustomerStatementTab } from "@/components/CustomerStatementTab";
import { AssignTemplateDropdown } from "@/components/AssignTemplateDropdown";
import { CompanyEmailsManager } from "@/components/CompanyEmailsManager";
import { CompanyApiKeys } from "@/components/CompanyApiKeys";
import { CompanyContactsManager } from "@/components/CompanyContactsManager";
import { CompanyUsersManager } from "@/components/CompanyUsersManager";
import { CompanyProductTemplates } from "@/components/CompanyProductTemplates";
import SignedImage from "@/components/SignedImage";
import { supabase } from "@/integrations/supabase/client";
import { getSignedArtworkUrl } from "@/lib/signedArtworkUrl";
import { toast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Papa from "papaparse";
import { z } from "zod";

const customerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  email: z.string().trim().email("Invalid email").max(255).optional().or(z.literal("")),
  phone: z.string().trim().max(50).optional().or(z.literal("")),
  billing_name: z.string().trim().max(200).optional().or(z.literal("")),
  billing_street: z.string().trim().max(500).optional().or(z.literal("")),
  billing_street2: z.string().trim().max(500).optional().or(z.literal("")),
  billing_city: z.string().trim().max(100).optional().or(z.literal("")),
  billing_state: z.string().trim().max(50).optional().or(z.literal("")),
  billing_zip: z.string().trim().max(20).optional().or(z.literal("")),
  shipping_name: z.string().trim().max(200).optional().or(z.literal("")),
  shipping_street: z.string().trim().max(500).optional().or(z.literal("")),
  shipping_street2: z.string().trim().max(500).optional().or(z.literal("")),
  shipping_city: z.string().trim().max(100).optional().or(z.literal("")),
  shipping_state: z.string().trim().max(50).optional().or(z.literal("")),
  shipping_zip: z.string().trim().max(20).optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  payment_terms: z.string().trim().max(200).optional().or(z.literal("")),
});

const productSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  state: z.string().trim().min(1, "State is required").max(50),
  item_id: z.string().trim().max(100).optional().or(z.literal("")),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  price: z.string().optional().or(z.literal("")),
  cost: z.string().optional().or(z.literal("")),
});

const CustomerDetail = () => {
  const { customerId } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [customerProducts, setCustomerProducts] = useState<any[]>([]);
  const [showAddProductDialog, setShowAddProductDialog] = useState(false);
  const [showCreateProductDialog, setShowCreateProductDialog] = useState(false);
  const [showEditProductDialog, setShowEditProductDialog] = useState(false);
  const [showBulkUploadDialog, setShowBulkUploadDialog] = useState(false);
  const [showUnsavedChangesDialog, setShowUnsavedChangesDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [uploadingBulk, setUploadingBulk] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<any[]>([]);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const [artworkFiles, setArtworkFiles] = useState<any[]>([]);
  const [selectedArtworkFile, setSelectedArtworkFile] = useState<string>("");
  const [productFormData, setProductFormData] = useState({
    name: "",
    state: "",
    item_id: "",
    description: "",
    price: "",
    cost: "",
  });
  const [productFormErrors, setProductFormErrors] = useState<Record<string, string>>({});
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [productViewMode, setProductViewMode] = useState<"templates" | "list">("templates");
  const [isInsideTemplateView, setIsInsideTemplateView] = useState(false);
  
  // Address management state
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [showAddAddressDialog, setShowAddAddressDialog] = useState(false);
  const [editingAddress, setEditingAddress] = useState<any>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [addressFormData, setAddressFormData] = useState({
    name: "",
    address_type: "shipping",
    street: "",
    city: "",
    state: "",
    zip: "",
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    is_default: false,
  });
  
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    billing_name: "",
    billing_street: "",
    billing_street2: "",
    billing_city: "",
    billing_state: "",
    billing_zip: "",
    shipping_name: "",
    shipping_street: "",
    shipping_street2: "",
    shipping_city: "",
    shipping_state: "",
    shipping_zip: "",
    notes: "",
    payment_terms: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (customerId) {
      fetchCustomerDetails();
      fetchProducts();
      fetchCustomerProducts();
      fetchSavedAddresses();
    }
  }, [customerId]);

  const fetchSavedAddresses = async () => {
    const { data, error } = await supabase
      .from('customer_addresses')
      .select('*')
      .eq('company_id', customerId)
      .order('is_default', { ascending: false });

    if (!error && data) {
      setSavedAddresses(data);
    }
  };

  const handleSaveAddress = async () => {
    if (!addressFormData.name.trim() || !addressFormData.street.trim()) {
      toast({
        title: "Error",
        description: "Name and street are required",
        variant: "destructive",
      });
      return;
    }

    setSavingAddress(true);
    try {
      const addressData = {
        company_id: customerId,
        name: addressFormData.name,
        address_type: addressFormData.address_type,
        street: addressFormData.street,
        city: addressFormData.city,
        state: addressFormData.state,
        zip: addressFormData.zip,
        customer_name: addressFormData.customer_name || formData.name,
        customer_email: addressFormData.customer_email || null,
        customer_phone: addressFormData.customer_phone || null,
        is_default: addressFormData.is_default,
      };

      if (editingAddress) {
        const { error } = await supabase
          .from('customer_addresses')
          .update(addressData)
          .eq('id', editingAddress.id);
        if (error) throw error;
        toast({ title: "Address updated" });
      } else {
        const { error } = await supabase
          .from('customer_addresses')
          .insert(addressData);
        if (error) throw error;
        toast({ title: "Address saved" });
      }

      setShowAddAddressDialog(false);
      setEditingAddress(null);
      resetAddressForm();
      fetchSavedAddresses();
    } catch (error: any) {
      toast({
        title: "Error saving address",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSavingAddress(false);
    }
  };

  const handleEditAddress = (address: any) => {
    setEditingAddress(address);
    setAddressFormData({
      name: address.name || "",
      address_type: address.address_type || "shipping",
      street: address.street || "",
      city: address.city || "",
      state: address.state || "",
      zip: address.zip || "",
      customer_name: address.customer_name || "",
      customer_email: address.customer_email || "",
      customer_phone: address.customer_phone || "",
      is_default: address.is_default || false,
    });
    setShowAddAddressDialog(true);
  };

  const handleDeleteAddress = async (addressId: string) => {
    setDeletingAddressId(addressId);
    try {
      const { error } = await supabase
        .from('customer_addresses')
        .delete()
        .eq('id', addressId);
      if (error) throw error;
      toast({ title: "Address deleted" });
      fetchSavedAddresses();
    } catch (error: any) {
      toast({
        title: "Error deleting address",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeletingAddressId(null);
    }
  };

  const resetAddressForm = () => {
    setAddressFormData({
      name: "",
      address_type: "shipping",
      street: "",
      city: "",
      state: "",
      zip: "",
      customer_name: "",
      customer_email: "",
      customer_phone: "",
      is_default: false,
    });
  };

  const fetchCustomerDetails = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('companies')
      .select('*')
      .eq('id', customerId)
      .single();

    if (error) {
      toast({
        title: "Error loading company",
        description: error.message,
        variant: "destructive",
      });
      navigate('/customers');
    } else {
      setCustomer(data);
      setFormData({
        name: data.name || "",
        email: data.email || "",
        phone: data.phone || "",
        billing_name: data.billing_name || "",
        billing_street: data.billing_street || "",
        billing_street2: data.billing_street2 || "",
        billing_city: data.billing_city || "",
        billing_state: data.billing_state || "",
        billing_zip: data.billing_zip || "",
        shipping_name: data.shipping_name || "",
        shipping_street: data.shipping_street || "",
        shipping_street2: data.shipping_street2 || "",
        shipping_city: data.shipping_city || "",
        shipping_state: data.shipping_state || "",
        shipping_zip: data.shipping_zip || "",
        notes: data.notes || "",
        payment_terms: (data as any).payment_terms || "",
      });
    }
    setLoading(false);
  };

  const fetchProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('name')
      .limit(50000);

    if (!error && data) {
      setProducts(data);
    }
  };

  const fetchCustomerProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('company_id', customerId)
      .order('name');

    if (!error && data) {
      // Cost/vendor moved to companion table product_costs
      const productIds = data.map((p: any) => p.id);
      const costMap: Record<string, { cost: number | null; preferred_vendor_id: string | null }> = {};
      if (productIds.length > 0) {
        const { data: costRows } = await (supabase as any)
          .from('product_costs')
          .select('product_id, cost, preferred_vendor_id')
          .in('product_id', productIds);
        (costRows || []).forEach((row: any) => {
          costMap[row.product_id] = { cost: row.cost, preferred_vendor_id: row.preferred_vendor_id };
        });
      }
      setCustomerProducts(data.map((p: any) => ({
        ...p,
        cost: costMap[p.id]?.cost ?? null,
        preferred_vendor_id: costMap[p.id]?.preferred_vendor_id ?? null,
      })));
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const validated = customerSchema.parse(formData);

      const { error } = await supabase
        .from('companies')
        .update(validated)
        .eq('id', customerId);

      if (error) throw error;

      toast({
        title: "Company updated",
        description: "Company information has been saved successfully.",
      });

      fetchCustomerDetails();
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) {
            errors[err.path[0] as string] = err.message;
          }
        });
        setFormErrors(errors);
      } else {
        toast({
          title: "Error saving company",
          description: error.message,
          variant: "destructive",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddProducts = async () => {
    try {
      const productsToUpdate = Array.from(selectedProducts);
      
      for (const productId of productsToUpdate) {
        const { error } = await supabase
          .from('products')
          .update({ company_id: customerId })
          .eq('id', productId);

        if (error) throw error;
      }

      toast({
        title: "Products added",
        description: `${productsToUpdate.length} product(s) linked to ${customer.name}`,
      });

      setShowAddProductDialog(false);
      setSelectedProducts(new Set());
      fetchCustomerProducts();
      fetchProducts();
    } catch (error: any) {
      toast({
        title: "Error adding products",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const [showDeleteProductDialog, setShowDeleteProductDialog] = useState(false);
  const [productToDelete, setProductToDelete] = useState<any>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const handleDeleteProductClick = (product: any) => {
    setProductToDelete(product);
    setShowDeleteProductDialog(true);
  };

  const handleDeleteProduct = async () => {
    if (!productToDelete) return;
    
    try {
      setDeletingProduct(true);
      
      // Check if product is used in non-draft orders (shipped, completed, etc.)
      const { data: activeOrderItems, error: orderItemsCheckError } = await supabase
        .from('order_items')
        .select('id, orders!inner(status)')
        .eq('product_id', productToDelete.id)
        .not('orders.status', 'eq', 'draft');

      if (orderItemsCheckError) {
        console.error('Error checking order items:', orderItemsCheckError);
      }

      if (activeOrderItems && activeOrderItems.length > 0) {
        // Set product_id to null for historical order items instead of blocking
        const { error: updateError } = await supabase
          .from('order_items')
          .update({ product_id: null })
          .eq('product_id', productToDelete.id);
        
        if (updateError) {
          console.error('Error unlinking order items:', updateError);
        }
      }

      // Delete order items from draft orders
      const { data: draftOrderItems } = await supabase
        .from('order_items')
        .select('id, orders!inner(status)')
        .eq('product_id', productToDelete.id)
        .eq('orders.status', 'draft');

      if (draftOrderItems && draftOrderItems.length > 0) {
        const draftItemIds = draftOrderItems.map(item => item.id);
        const { error: deleteItemsError } = await supabase
          .from('order_items')
          .delete()
          .in('id', draftItemIds);
        
        if (deleteItemsError) {
          console.error('Error deleting draft order items:', deleteItemsError);
        }
      }

      // Delete related inventory records
      const { error: inventoryError } = await supabase
        .from('inventory')
        .delete()
        .eq('product_id', productToDelete.id);

      if (inventoryError) {
        console.error('Error deleting inventory:', inventoryError);
      }

      // Delete related product_states
      const { error: statesError } = await supabase
        .from('product_states')
        .delete()
        .eq('product_id', productToDelete.id);

      if (statesError) {
        console.error('Error deleting product states:', statesError);
      }

      // Then delete the product
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', productToDelete.id);

      if (error) throw error;

      toast({
        title: "Product deleted",
        description: `${productToDelete.name} has been deleted successfully`,
      });

      setShowDeleteProductDialog(false);
      setProductToDelete(null);
      fetchCustomerProducts();
      fetchProducts();
    } catch (error: any) {
      toast({
        title: "Error deleting product",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeletingProduct(false);
    }
  };

  const handleDuplicateProduct = async (product: any) => {
    try {
      const tempSKU = `VB-${Math.floor(10000 + Math.random() * 90000)}`;
      
      const { data: newProduct, error } = await supabase
        .from('products')
        .insert({
          name: `${product.name} (Copy)`,
          description: product.description,
          price: product.price,
          state: product.state,
          item_id: tempSKU,
          template_id: product.template_id || null,
          company_id: customerId
        })
        .select()
        .single();

      if (error) throw error;

      // Cost moved to companion table product_costs
      if (newProduct) {
        await (supabase as any)
          .from('product_costs')
          .upsert({ product_id: newProduct.id, cost: product.cost ?? null }, { onConflict: 'product_id' });
      }

      toast({
        title: "Product duplicated",
        description: "Product has been duplicated successfully.",
      });

      fetchCustomerProducts();
    } catch (error) {
      console.error('Error duplicating product:', error);
      toast({
        title: "Error",
        description: "Failed to duplicate product.",
        variant: "destructive",
      });
    }
  };

  const toggleProductSelection = (productId: string) => {
    setSelectedProducts(prev => {
      const newSet = new Set(prev);
      if (newSet.has(productId)) {
        newSet.delete(productId);
      } else {
        newSet.add(productId);
      }
      return newSet;
    });
  };

  const handleCreateProduct = async () => {
    try {
      setCreatingProduct(true);
      setProductFormErrors({});
      
      const validated = productSchema.parse(productFormData);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userRole } = await supabase
        .from('user_roles')
        .select('company_id')
        .eq('user_id', user.id)
        .single();

      if (!userRole) throw new Error("No company found");

      // Check if item_id already exists
      if (validated.item_id) {
        const { data: existingProduct } = await supabase
          .from('products')
          .select('id, name')
          .eq('item_id', validated.item_id)
          .single();

        if (existingProduct) {
          throw new Error(`Item ID "${validated.item_id}" already exists for product: ${existingProduct.name}`);
        }
      }

      const productData = {
        name: validated.name,
        state: validated.state,
        item_id: validated.item_id || null,
        description: validated.description || null,
        price: validated.price ? parseFloat(validated.price) : null,
        company_id: customerId, // customerId is now the company ID
      };

      const { data: newProduct, error } = await supabase
        .from('products')
        .insert([productData])
        .select()
        .single();

      if (error) throw error;

      // Cost moved to companion table product_costs
      if (newProduct) {
        await (supabase as any)
          .from('product_costs')
          .upsert({ product_id: newProduct.id, cost: validated.cost ? parseFloat(validated.cost) : null }, { onConflict: 'product_id' });
      }

      toast({
        title: "Product created",
        description: `${validated.name} has been created and linked to ${customer.name}`,
      });

      setShowCreateProductDialog(false);
      setProductFormData({
        name: "",
        state: "",
        item_id: "",
        description: "",
        price: "",
        cost: "",
      });
      fetchCustomerProducts();
      fetchProducts();
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) {
            errors[err.path[0] as string] = err.message;
          }
        });
        setProductFormErrors(errors);
      } else {
        toast({
          title: "Error creating product",
          description: error.message,
          variant: "destructive",
        });
      }
    } finally {
      setCreatingProduct(false);
    }
  };

  const fetchArtworkForProduct = async (itemId: string) => {
    if (!itemId) {
      setArtworkFiles([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('artwork_files')
        .select('*')
        .eq('sku', itemId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setArtworkFiles(data || []);
    } catch (error) {
      console.error('Error fetching artwork:', error);
      setArtworkFiles([]);
    }
  };

  const handleEditProduct = async (product: any) => {
    console.log("=== EDITING PRODUCT ===");
    console.log("Full product object:", JSON.stringify(product, null, 2));
    console.log("Product state value:", product.state);
    console.log("Product item_id value:", product.item_id);
    console.log("Product item_id type:", typeof product.item_id);
    
    setEditingProduct(product);
    setHasUnsavedChanges(false);
    const formData = {
      name: product.name || "",
      state: product.state || "general",
      item_id: product.item_id || "",
      description: product.description || "",
      price: product.price?.toString() || "",
      cost: product.cost?.toString() || "",
    };
    console.log("Form data being set:", formData);
    setProductFormData(formData);
    setProductFormErrors({});
    setSelectedArtworkFile("");
    
    // Fetch artwork files for this product
    if (product.item_id) {
      await fetchArtworkForProduct(product.item_id);
    }
    
    setShowEditProductDialog(true);
  };

  const handleUpdateProduct = async () => {
    console.log("=== UPDATING PRODUCT ===");
    console.log("Form data:", JSON.stringify(productFormData, null, 2));
    console.log("Editing product ID:", editingProduct?.id);
    
    try {
      setCreatingProduct(true);
      setProductFormErrors({});
      
      console.log("Validating form data...");
      const validated = productSchema.parse(productFormData);
      console.log("Validated data:", JSON.stringify(validated, null, 2));

      const productData = {
        name: validated.name,
        state: validated.state,
        item_id: validated.item_id || null,
        description: validated.description || null,
        price: validated.price ? parseFloat(validated.price) : null,
      };
      console.log("Product data to update:", JSON.stringify(productData, null, 2));

      const { data, error } = await supabase
        .from('products')
        .update(productData)
        .eq('id', editingProduct.id)
        .select();

      // Cost moved to companion table product_costs
      const { error: costError } = await (supabase as any)
        .from('product_costs')
        .upsert({ product_id: editingProduct.id, cost: validated.cost ? parseFloat(validated.cost) : null }, { onConflict: 'product_id' });
      if (costError) {
        // Non-fatal: cost is admin-only data (product_costs is admin/finance-write).
        // A non-admin editing other product fields must not break here.
        console.error("Database error (product_costs):", costError);
      }

      console.log("Update result - data:", data);
      console.log("Update result - error:", error);

      if (error) {
        console.error("Database error:", error);
        throw error;
      }

      if (!data || data.length === 0) {
        const permissionError = new Error("Update failed - no rows returned. This usually means RLS policies are blocking the update or the product doesn't exist.");
        console.error(permissionError);
        throw permissionError;
      }

      console.log("Update successful! Updated product:", data[0]);

      toast({
        title: "Product updated",
        description: `${validated.name} has been updated successfully`,
      });

      setShowEditProductDialog(false);
      setEditingProduct(null);
      setHasUnsavedChanges(false);
      setProductFormData({
        name: "",
        state: "",
        item_id: "",
        description: "",
        price: "",
        cost: "",
      });
      fetchCustomerProducts();
      fetchProducts();
    } catch (error: any) {
      console.error("Error in handleUpdateProduct:", error);
      if (error instanceof z.ZodError) {
        console.log("Validation errors:", error.errors);
        const errors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path[0]) {
            errors[err.path[0] as string] = err.message;
          }
        });
        setProductFormErrors(errors);
      } else {
        toast({
          title: "Error updating product",
          description: error.message,
          variant: "destructive",
        });
      }
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleCsvUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvFile(file);
    setCsvErrors([]);
    setUploadingBulk(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          // Use AI to intelligently parse the CSV data
          const { data: parsed, error } = await supabase.functions.invoke('parse-product-csv', {
            body: { csvRows: results.data }
          });

          if (error) throw error;

          setCsvData(parsed.products || []);
          setCsvErrors(parsed.errors || []);
          
          if (parsed.products.length > 0) {
            toast({
              title: "CSV Parsed with AI",
              description: `Successfully parsed ${parsed.products.length} products`,
            });
          }
        } catch (error) {
          console.error('AI parsing failed, falling back to simple parse:', error);
          
          // Fallback to simple parsing if AI fails
          const errors: string[] = [];
          const validData: any[] = [];

          results.data.forEach((row: any, index) => {
            if (!row.name) {
              errors.push(`Row ${index + 1}: Missing required field (name)`);
            } else {
              validData.push({
                name: row.name,
                item_id: row.item_id || row.sku || "",
                description: row.description || "",
                price: row.price || "",
                cost: row.cost || "",
              });
            }
          });

          setCsvData(validData);
          setCsvErrors(errors);
        } finally {
          setUploadingBulk(false);
        }
      },
      error: (error) => {
        toast({
          title: "CSV Parse Error",
          description: error.message,
          variant: "destructive",
        });
        setUploadingBulk(false);
      },
    });
  };

  const handleBulkCreate = async () => {
    try {
      setUploadingBulk(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: userRole } = await supabase
        .from('user_roles')
        .select('company_id')
        .eq('user_id', user.id)
        .single();

      if (!userRole) throw new Error("No company found");

      // Check for duplicate item_ids in CSV
      const itemIds = csvData
        .map(row => row.item_id)
        .filter(id => id); // Remove empty values

      // Check for duplicates within the CSV itself
      const idCounts: Record<string, number> = {};
      for (const id of itemIds) {
        idCounts[id] = (idCounts[id] || 0) + 1;
      }
      const duplicateIdsInCsv = Object.entries(idCounts)
        .filter(([, count]) => count > 1)
        .map(([id, count]) => `"${id}" (appears ${count} times in CSV)`);

      if (duplicateIdsInCsv.length > 0) {
        throw new Error(`Duplicate Item IDs in CSV: ${duplicateIdsInCsv.join(', ')}`);
      }

      if (itemIds.length > 0) {
        const { data: existingProducts } = await supabase
          .from('products')
          .select('item_id, name')
          .in('item_id', itemIds);

        if (existingProducts && existingProducts.length > 0) {
          const duplicates = existingProducts.map(p => `"${p.item_id}" (${p.name})`).join(', ');
          throw new Error(`The following Item IDs already exist: ${duplicates}`);
        }
      }

      const productsToCreate = csvData.map((row) => ({
        name: row.name,
        state: row.state || "general",
        item_id: row.item_id || null,
        description: row.description || null,
        price: row.price ? parseFloat(row.price) : null,
        company_id: customerId, // customerId is now the company ID
      }));

      const csvCosts = csvData.map((row) => (row.cost ? parseFloat(row.cost) : null));

      const { data: insertedProducts, error } = await supabase
        .from('products')
        .insert(productsToCreate)
        .select('id');

      if (error) throw error;

      // Cost moved to companion table product_costs
      const costRows = (insertedProducts || [])
        .map((row, idx) => ({ product_id: row.id, cost: csvCosts[idx] ?? null }))
        .filter(r => r.cost !== null);
      if (costRows.length > 0) {
        await (supabase as any)
          .from('product_costs')
          .upsert(costRows, { onConflict: 'product_id' });
      }

      toast({
        title: "Products created",
        description: `Successfully created ${csvData.length} products for ${customer.name}`,
      });

      setShowBulkUploadDialog(false);
      setCsvFile(null);
      setCsvData([]);
      setCsvErrors([]);
      fetchCustomerProducts();
      fetchProducts();
    } catch (error: any) {
      toast({
        title: "Error creating products",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploadingBulk(false);
    }
  };

  const downloadCsvTemplate = () => {
    const template = "name,state,item_id,description,price,cost\n" +
                     "Sample Product,CA,SKU-001,Product description,10.99,5.50\n" +
                     "Another Product,general,SKU-002,Another description,15.99,8.00";
    
    const blob = new Blob([template], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'product_template.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const availableProducts = products.filter(p => p.company_id === customerId);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto py-12 text-center">
        <p className="text-muted-foreground">Loading customer...</p>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="max-w-7xl mx-auto py-12 text-center">
        <p className="text-muted-foreground">Customer not found</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <BackButton to="/customers" label="Back to Customers" />
          <div>
            <h1 className="text-3xl font-bold">{customer.name}</h1>
            <p className="text-muted-foreground mt-1">Manage company information, contacts, and products</p>
          </div>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="h-4 w-4 mr-2" />
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 py-4">
          <div>
            <Label htmlFor="company_sales_rep" className="text-sm font-semibold">Salesperson</Label>
            <p className="text-xs text-muted-foreground">Gets vendor update emails for this company, with Carrie and Taz.</p>
          </div>
          <SalesRepSelect
            id="company_sales_rep"
            className="w-72"
            value={customer.sales_rep_email}
            onChange={async (email) => {
              const prev = customer.sales_rep_email;
              setCustomer({ ...customer, sales_rep_email: email });
              const { error } = await supabase.from("companies").update({ sales_rep_email: email }).eq("id", customer.id);
              if (error) {
                setCustomer({ ...customer, sales_rep_email: prev });
                toast({ title: "Couldn't update salesperson", description: error.message, variant: "destructive" });
              } else {
                toast({ title: "Salesperson updated" });
              }
            }}
          />
        </CardContent>
      </Card>

      {/* QuickBooks Status */}
      {customer.quickbooks_id && (
        <Card>
          <CardContent className="flex items-center gap-4 py-4">
            <Badge variant="outline" className="bg-success/10 text-success border-success/20">
              QuickBooks Synced
            </Badge>
            <span className="text-sm text-muted-foreground">
              ID: {customer.quickbooks_id}
            </span>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="info" className="space-y-6">
        <TabsList>
          <TabsTrigger value="info">
            <Building2 className="h-4 w-4 mr-2" />
            Information
          </TabsTrigger>
          <TabsTrigger value="contacts">
            <UserCircle className="h-4 w-4 mr-2" />
            Contacts
          </TabsTrigger>
          <TabsTrigger value="addresses">
            <MapPin className="h-4 w-4 mr-2" />
            Addresses ({savedAddresses.length})
          </TabsTrigger>
          <TabsTrigger value="products">
            <Package className="h-4 w-4 mr-2" />
            Products ({customerProducts.length})
          </TabsTrigger>
          <TabsTrigger value="statement">
            <Receipt className="h-4 w-4 mr-2" />
            Statement
          </TabsTrigger>
        </TabsList>

        {/* Information Tab */}
        <TabsContent value="info" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Contact Information</CardTitle>
              <CardDescription>Primary contact details for this company</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Label htmlFor="name">Company Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                  {formErrors.name && <p className="text-sm text-destructive mt-1">{formErrors.name}</p>}
                </div>
                <div>
                  <Label htmlFor="email">
                    <Mail className="h-4 w-4 inline mr-2" />
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                  {formErrors.email && <p className="text-sm text-destructive mt-1">{formErrors.email}</p>}
                </div>
                <div>
                  <Label htmlFor="phone">
                    <Phone className="h-4 w-4 inline mr-2" />
                    Phone
                  </Label>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Additional Emails */}
          {customerId && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Additional Emails
                </CardTitle>
                <CardDescription>
                  Add multiple email addresses for different purposes (billing, orders, shipping, etc.)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CompanyEmailsManager companyId={customerId} />
              </CardContent>
            </Card>
          )}

          {customerId && <CompanyApiKeys companyId={customerId} />}

          <Card>
            <CardHeader>
              <CardTitle>
                <MapPin className="h-4 w-4 inline mr-2" />
                Billing Address
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Label htmlFor="billing_name">Name / Attn</Label>
                  <Input
                    id="billing_name"
                    value={formData.billing_name}
                    onChange={(e) => setFormData({ ...formData, billing_name: e.target.value })}
                    placeholder="Name or attention line"
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="billing_street">Street Address</Label>
                  <Input
                    id="billing_street"
                    value={formData.billing_street}
                    onChange={(e) => setFormData({ ...formData, billing_street: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="billing_street2">Address Line 2</Label>
                  <Input
                    id="billing_street2"
                    value={formData.billing_street2}
                    onChange={(e) => setFormData({ ...formData, billing_street2: e.target.value })}
                    placeholder="Suite, unit, floor, etc."
                  />
                </div>
                <div>
                  <Label htmlFor="billing_city">City</Label>
                  <Input
                    id="billing_city"
                    value={formData.billing_city}
                    onChange={(e) => setFormData({ ...formData, billing_city: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="billing_state">State</Label>
                  <Input
                    id="billing_state"
                    value={formData.billing_state}
                    onChange={(e) => setFormData({ ...formData, billing_state: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="billing_zip">ZIP Code</Label>
                  <Input
                    id="billing_zip"
                    value={formData.billing_zip}
                    onChange={(e) => setFormData({ ...formData, billing_zip: e.target.value })}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <MapPin className="h-4 w-4 inline mr-2" />
                Shipping Address
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Label htmlFor="shipping_name">Name / Attn</Label>
                  <Input
                    id="shipping_name"
                    value={formData.shipping_name}
                    onChange={(e) => setFormData({ ...formData, shipping_name: e.target.value })}
                    placeholder="Name or attention line"
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="shipping_street">Street Address</Label>
                  <Input
                    id="shipping_street"
                    value={formData.shipping_street}
                    onChange={(e) => setFormData({ ...formData, shipping_street: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="shipping_street2">Address Line 2</Label>
                  <Input
                    id="shipping_street2"
                    value={formData.shipping_street2}
                    onChange={(e) => setFormData({ ...formData, shipping_street2: e.target.value })}
                    placeholder="Suite, unit, floor, etc."
                  />
                </div>
                <div>
                  <Label htmlFor="shipping_city">City</Label>
                  <Input
                    id="shipping_city"
                    value={formData.shipping_city}
                    onChange={(e) => setFormData({ ...formData, shipping_city: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="shipping_state">State</Label>
                  <Input
                    id="shipping_state"
                    value={formData.shipping_state}
                    onChange={(e) => setFormData({ ...formData, shipping_state: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="shipping_zip">ZIP Code</Label>
                  <Input
                    id="shipping_zip"
                    value={formData.shipping_zip}
                    onChange={(e) => setFormData({ ...formData, shipping_zip: e.target.value })}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment Terms</CardTitle>
              <CardDescription>
                Default payment terms for this company. Used when creating new orders, quotes and invoices. Leave blank for no default.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Input
                value={formData.payment_terms}
                onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                placeholder='e.g. "Net 30", "Due on receipt", "50% deposit, balance before ship"'
                maxLength={200}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Additional notes about this customer..."
                rows={4}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contacts Tab */}
        <TabsContent value="contacts" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCircle className="h-5 w-5" />
                Company Contacts
              </CardTitle>
              <CardDescription>
                Manage contact people for this company. Set a primary contact for default communications.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {customerId && <CompanyContactsManager companyId={customerId} />}
            </CardContent>
          </Card>

          {/* Company Portal Users Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Portal Users
              </CardTitle>
              <CardDescription>
                Users who can log into the portal and access this company's data.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {customerId && <CompanyUsersManager companyId={customerId} companyName={customer?.name} />}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Addresses Tab */}
        <TabsContent value="addresses" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Saved Addresses</CardTitle>
                  <CardDescription>Manage shipping and billing addresses for this company</CardDescription>
                </div>
                <Button onClick={() => {
                  resetAddressForm();
                  setEditingAddress(null);
                  setAddressFormData(prev => ({ ...prev, customer_name: formData.name }));
                  setShowAddAddressDialog(true);
                }}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Address
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {savedAddresses.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <MapPin className="h-12 w-12 mx-auto mb-4 opacity-20" />
                  <p>No saved addresses yet</p>
                  <p className="text-sm">Add addresses to quickly load them when creating orders</p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {savedAddresses.map((address) => (
                    <div key={address.id} className="border rounded-lg p-4 space-y-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium">{address.name}</h4>
                          <Badge variant="outline" className="text-xs">
                            {address.address_type}
                          </Badge>
                          {address.is_default && (
                            <Badge variant="secondary" className="text-xs">Default</Badge>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-7 w-7 p-0"
                            onClick={() => handleEditAddress(address)}
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteAddress(address.id)}
                            disabled={deletingAddressId === address.id}
                          >
                            {deletingAddressId === address.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                          </Button>
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        <p>{address.street}</p>
                        <p>{address.city}, {address.state} {address.zip}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Products Tab */}
        <TabsContent value="products" className="space-y-6">
          {/* View Toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center border rounded-lg p-1 bg-muted/30">
              <Button
                variant={productViewMode === "templates" ? "secondary" : "ghost"}
                size="sm"
                className="h-8"
                onClick={() => setProductViewMode("templates")}
              >
                <LayoutGrid className="h-4 w-4 mr-1.5" />
                Templates
              </Button>
              <Button
                variant={productViewMode === "list" ? "secondary" : "ghost"}
                size="sm"
                className="h-8"
                onClick={() => setProductViewMode("list")}
              >
                <List className="h-4 w-4 mr-1.5" />
                All Products
              </Button>
            </div>
            {!(productViewMode === "templates" && isInsideTemplateView) && (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setShowAddProductDialog(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Link Existing
                </Button>
                <Button variant="outline" onClick={() => setShowBulkUploadDialog(true)}>
                  <Upload className="h-4 w-4 mr-2" />
                  Bulk Upload
                </Button>
                <Button onClick={() => setShowCreateProductDialog(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create New
                </Button>
              </div>
            )}
          </div>

          {/* Templates Grid View */}
          {productViewMode === "templates" && (
            <CompanyProductTemplates
              companyId={customerId!}
              companyName={customer.name}
              onProductsChange={fetchCustomerProducts}
              onTemplateViewChange={setIsInsideTemplateView}
            />
          )}

          {/* List View - Updated to match Products page */}
          {productViewMode === "list" && (
            <Card className="overflow-hidden">
              {/* Header */}
              <div className="p-4 border-b border-border">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-semibold">All Products</h3>
                    <p className="text-sm text-muted-foreground">All products associated with {customer.name}</p>
                  </div>
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search products by name or item ID..."
                    value={productSearchQuery}
                    onChange={(e) => setProductSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {/* Table Header */}
              <div className="bg-muted/50 border-b border-border px-4 py-3">
                <div className="grid grid-cols-12 gap-4 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  <div className="col-span-1"></div>
                  <div className="col-span-2">Product ID</div>
                  <div className="col-span-1">Preview</div>
                  <div className="col-span-4">Name</div>
                  <div className="col-span-2">State</div>
                  <div className="col-span-1">Price</div>
                  <div className="col-span-1">Actions</div>
                </div>
              </div>

              {/* Table Body */}
              <div className="divide-y divide-border">
                {customerProducts.filter(product => {
                  const query = productSearchQuery.toLowerCase();
                  return product.name.toLowerCase().includes(query) ||
                         product.item_id?.toLowerCase().includes(query) ||
                         product.description?.toLowerCase().includes(query);
                }).length === 0 ? (
                  <div className="text-center py-16">
                    <Package className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                    <p className="font-medium">{productSearchQuery ? 'No products match your search' : 'No products linked yet'}</p>
                    <p className="text-sm text-muted-foreground">{productSearchQuery ? 'Try a different search term' : 'Click "Create New" to add products'}</p>
                  </div>
                ) : (
                  customerProducts.filter(product => {
                    const query = productSearchQuery.toLowerCase();
                    return product.name.toLowerCase().includes(query) ||
                           product.item_id?.toLowerCase().includes(query) ||
                           product.description?.toLowerCase().includes(query);
                  }).map((product) => (
                    <div
                      key={product.id}
                      className="grid grid-cols-12 gap-4 px-4 py-3 hover:bg-accent/30 transition-colors items-center"
                    >
                      <div className="col-span-1"></div>
                      <div className="col-span-2 font-mono text-xs truncate">
                        {product.item_id || `${product.id.slice(0, 8)}...`}
                      </div>
                      <div className="col-span-1">
                        {product.image_url ? (
                          <SignedImage
                            src={product.image_url}
                            alt={product.name}
                            className="w-10 h-10 object-cover rounded-md border border-border"
                          />
                        ) : (
                          <div className="w-10 h-10 bg-muted rounded-md border border-border flex items-center justify-center">
                            <Package className="h-4 w-4 text-muted-foreground" />
                          </div>
                        )}
                      </div>
                      <div className="col-span-4">
                        <span className="text-sm font-medium truncate block">{product.name}</span>
                      </div>
                      <div className="col-span-2">
                        {product.state && (
                          <Badge variant="outline" className="text-xs">
                            {product.state === 'general' ? 'General' : product.state}
                          </Badge>
                        )}
                      </div>
                      <div className="col-span-1 text-sm font-medium">
                        {product.price ? `$${parseFloat(product.price).toFixed(3)}` : '—'}
                      </div>
                      <div className="col-span-1 flex items-center gap-1">
                        <AssignTemplateDropdown
                          productId={product.id}
                          currentTemplateId={product.template_id || null}
                          companyId={customerId}
                          onTemplateAssigned={fetchCustomerProducts}
                        />
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8"
                          onClick={() => handleDuplicateProduct(product)}
                          title="Duplicate product"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8"
                          onClick={() => handleEditProduct(product)}
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDeleteProductClick(product)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}
        </TabsContent>

        {/* Statement Tab */}
        <TabsContent value="statement">
          {customerId && (
            <CustomerStatementTab 
              companyId={customerId} 
              companyName={customer.name} 
            />
          )}
        </TabsContent>
      </Tabs>

      {/* Add Products Dialog */}
      <Dialog open={showAddProductDialog} onOpenChange={setShowAddProductDialog}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Products to {customer.name}</DialogTitle>
            <DialogDescription>
              Select products to link to this customer
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {availableProducts.filter(p => !customerProducts.find(cp => cp.id === p.id)).length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No available products to add</p>
                <p className="text-sm mt-2">All products are already linked to this customer or other customers</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {availableProducts
                  .filter(p => !customerProducts.find(cp => cp.id === p.id))
                  .map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-4 p-3 border rounded-lg hover:bg-muted/50 cursor-pointer"
                      onClick={() => toggleProductSelection(product.id)}
                    >
                      <Checkbox
                        checked={selectedProducts.has(product.id)}
                        onCheckedChange={() => toggleProductSelection(product.id)}
                      />
                      {product.image_url ? (
                        <SignedImage
                          src={product.image_url}
                          alt={product.name}
                          className="w-10 h-10 object-cover rounded"
                        />
                      ) : (
                        <div className="w-10 h-10 bg-muted rounded flex items-center justify-center">
                          <Package className="h-5 w-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="font-medium">{product.name}</p>
                        <div className="flex items-center gap-2 mt-1">
                          {product.item_id && (
                            <span className="text-xs text-muted-foreground font-mono">
                              {product.item_id}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowAddProductDialog(false);
              setSelectedProducts(new Set());
            }}>
              Cancel
            </Button>
            <Button
              onClick={handleAddProducts}
              disabled={selectedProducts.size === 0}
            >
              Add {selectedProducts.size} Product{selectedProducts.size !== 1 ? 's' : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Product Dialog */}
      <Dialog open={showCreateProductDialog} onOpenChange={setShowCreateProductDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Product for {customer.name}</DialogTitle>
            <DialogDescription>
              This product will be automatically linked to this customer
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="product_name">Product Name *</Label>
                <Input
                  id="product_name"
                  value={productFormData.name}
                  onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                />
                {productFormErrors.name && <p className="text-sm text-destructive mt-1">{productFormErrors.name}</p>}
              </div>
              <div>
                <Label htmlFor="product_state">State *</Label>
                <Select
                  value={productFormData.state}
                  onValueChange={(value) => setProductFormData({ ...productFormData, state: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General (No State Specificity)</SelectItem>
                    <SelectItem value="AL">Alabama</SelectItem>
                    <SelectItem value="AK">Alaska</SelectItem>
                    <SelectItem value="AZ">Arizona</SelectItem>
                    <SelectItem value="AR">Arkansas</SelectItem>
                    <SelectItem value="CA">California</SelectItem>
                    <SelectItem value="CO">Colorado</SelectItem>
                    <SelectItem value="CT">Connecticut</SelectItem>
                    <SelectItem value="DE">Delaware</SelectItem>
                    <SelectItem value="FL">Florida</SelectItem>
                    <SelectItem value="GA">Georgia</SelectItem>
                    <SelectItem value="HI">Hawaii</SelectItem>
                    <SelectItem value="ID">Idaho</SelectItem>
                    <SelectItem value="IL">Illinois</SelectItem>
                    <SelectItem value="IN">Indiana</SelectItem>
                    <SelectItem value="IA">Iowa</SelectItem>
                    <SelectItem value="KS">Kansas</SelectItem>
                    <SelectItem value="KY">Kentucky</SelectItem>
                    <SelectItem value="LA">Louisiana</SelectItem>
                    <SelectItem value="ME">Maine</SelectItem>
                    <SelectItem value="MD">Maryland</SelectItem>
                    <SelectItem value="MA">Massachusetts</SelectItem>
                    <SelectItem value="MI">Michigan</SelectItem>
                    <SelectItem value="MN">Minnesota</SelectItem>
                    <SelectItem value="MS">Mississippi</SelectItem>
                    <SelectItem value="MO">Missouri</SelectItem>
                    <SelectItem value="MT">Montana</SelectItem>
                    <SelectItem value="NE">Nebraska</SelectItem>
                    <SelectItem value="NV">Nevada</SelectItem>
                    <SelectItem value="NH">New Hampshire</SelectItem>
                    <SelectItem value="NJ">New Jersey</SelectItem>
                    <SelectItem value="NM">New Mexico</SelectItem>
                    <SelectItem value="NY">New York</SelectItem>
                    <SelectItem value="NC">North Carolina</SelectItem>
                    <SelectItem value="ND">North Dakota</SelectItem>
                    <SelectItem value="OH">Ohio</SelectItem>
                    <SelectItem value="OK">Oklahoma</SelectItem>
                    <SelectItem value="OR">Oregon</SelectItem>
                    <SelectItem value="PA">Pennsylvania</SelectItem>
                    <SelectItem value="RI">Rhode Island</SelectItem>
                    <SelectItem value="SC">South Carolina</SelectItem>
                    <SelectItem value="SD">South Dakota</SelectItem>
                    <SelectItem value="TN">Tennessee</SelectItem>
                    <SelectItem value="TX">Texas</SelectItem>
                    <SelectItem value="UT">Utah</SelectItem>
                    <SelectItem value="VT">Vermont</SelectItem>
                    <SelectItem value="VA">Virginia</SelectItem>
                    <SelectItem value="WA">Washington</SelectItem>
                    <SelectItem value="WV">West Virginia</SelectItem>
                    <SelectItem value="WI">Wisconsin</SelectItem>
                    <SelectItem value="WY">Wyoming</SelectItem>
                  </SelectContent>
                </Select>
                {productFormErrors.state && <p className="text-sm text-destructive mt-1">{productFormErrors.state}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="product_item_id">Item ID / SKU</Label>
                <Input
                  id="product_item_id"
                  value={productFormData.item_id}
                  onChange={(e) => setProductFormData({ ...productFormData, item_id: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="product_price">Price</Label>
                <Input
                  id="product_price"
                  type="number"
                  step="0.01"
                  value={productFormData.price}
                  onChange={(e) => setProductFormData({ ...productFormData, price: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="product_cost">Cost</Label>
              <Input
                id="product_cost"
                type="number"
                step="0.01"
                value={productFormData.cost}
                onChange={(e) => setProductFormData({ ...productFormData, cost: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="product_description">Description</Label>
              <Textarea
                id="product_description"
                value={productFormData.description}
                onChange={(e) => setProductFormData({ ...productFormData, description: e.target.value })}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowCreateProductDialog(false);
              setProductFormData({
                name: "",
                state: "",
                item_id: "",
                description: "",
                price: "",
                cost: "",
              });
              setProductFormErrors({});
            }}>
              Cancel
            </Button>
            <Button onClick={handleCreateProduct} disabled={creatingProduct}>
              {creatingProduct ? "Creating..." : "Create Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Product Dialog */}
      <Dialog open={showEditProductDialog} onOpenChange={(open) => {
        if (!open && hasUnsavedChanges) {
          setShowUnsavedChangesDialog(true);
        } else if (!open) {
          setShowEditProductDialog(false);
          setEditingProduct(null);
          setHasUnsavedChanges(false);
          setProductFormData({
            name: "",
            state: "",
            item_id: "",
            description: "",
            price: "",
            cost: "",
          });
          setProductFormErrors({});
        }
      }}>
        <DialogContent className="max-w-2xl" key={editingProduct?.id || 'new'}>
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
            <DialogDescription>
              Update product information
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit_product_name">Product Name *</Label>
                <Input
                  id="edit_product_name"
                  value={productFormData.name}
                  onChange={(e) => {
                    setProductFormData({ ...productFormData, name: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                />
                {productFormErrors.name && <p className="text-sm text-destructive mt-1">{productFormErrors.name}</p>}
              </div>
              <div>
                <Label htmlFor="edit_product_state">State *</Label>
                <Select
                  value={productFormData.state}
                  onValueChange={(value) => {
                    setProductFormData({ ...productFormData, state: value });
                    setHasUnsavedChanges(true);
                  }}
                >
                  <SelectTrigger id="edit_product_state">
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General (No State Specificity)</SelectItem>
                    <SelectItem value="AL">Alabama</SelectItem>
                    <SelectItem value="AK">Alaska</SelectItem>
                    <SelectItem value="AZ">Arizona</SelectItem>
                    <SelectItem value="AR">Arkansas</SelectItem>
                    <SelectItem value="CA">California</SelectItem>
                    <SelectItem value="CO">Colorado</SelectItem>
                    <SelectItem value="CT">Connecticut</SelectItem>
                    <SelectItem value="DE">Delaware</SelectItem>
                    <SelectItem value="FL">Florida</SelectItem>
                    <SelectItem value="GA">Georgia</SelectItem>
                    <SelectItem value="HI">Hawaii</SelectItem>
                    <SelectItem value="ID">Idaho</SelectItem>
                    <SelectItem value="IL">Illinois</SelectItem>
                    <SelectItem value="IN">Indiana</SelectItem>
                    <SelectItem value="IA">Iowa</SelectItem>
                    <SelectItem value="KS">Kansas</SelectItem>
                    <SelectItem value="KY">Kentucky</SelectItem>
                    <SelectItem value="LA">Louisiana</SelectItem>
                    <SelectItem value="ME">Maine</SelectItem>
                    <SelectItem value="MD">Maryland</SelectItem>
                    <SelectItem value="MA">Massachusetts</SelectItem>
                    <SelectItem value="MI">Michigan</SelectItem>
                    <SelectItem value="MN">Minnesota</SelectItem>
                    <SelectItem value="MS">Mississippi</SelectItem>
                    <SelectItem value="MO">Missouri</SelectItem>
                    <SelectItem value="MT">Montana</SelectItem>
                    <SelectItem value="NE">Nebraska</SelectItem>
                    <SelectItem value="NV">Nevada</SelectItem>
                    <SelectItem value="NH">New Hampshire</SelectItem>
                    <SelectItem value="NJ">New Jersey</SelectItem>
                    <SelectItem value="NM">New Mexico</SelectItem>
                    <SelectItem value="NY">New York</SelectItem>
                    <SelectItem value="NC">North Carolina</SelectItem>
                    <SelectItem value="ND">North Dakota</SelectItem>
                    <SelectItem value="OH">Ohio</SelectItem>
                    <SelectItem value="OK">Oklahoma</SelectItem>
                    <SelectItem value="OR">Oregon</SelectItem>
                    <SelectItem value="PA">Pennsylvania</SelectItem>
                    <SelectItem value="RI">Rhode Island</SelectItem>
                    <SelectItem value="SC">South Carolina</SelectItem>
                    <SelectItem value="SD">South Dakota</SelectItem>
                    <SelectItem value="TN">Tennessee</SelectItem>
                    <SelectItem value="TX">Texas</SelectItem>
                    <SelectItem value="UT">Utah</SelectItem>
                    <SelectItem value="VT">Vermont</SelectItem>
                    <SelectItem value="VA">Virginia</SelectItem>
                    <SelectItem value="WA">Washington</SelectItem>
                    <SelectItem value="WV">West Virginia</SelectItem>
                    <SelectItem value="WI">Wisconsin</SelectItem>
                    <SelectItem value="WY">Wyoming</SelectItem>
                  </SelectContent>
                </Select>
                {productFormErrors.state && <p className="text-sm text-destructive mt-1">{productFormErrors.state}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit_product_item_id">Item ID / SKU</Label>
                <Input
                  id="edit_product_item_id"
                  value={productFormData.item_id}
                  onChange={(e) => {
                    setProductFormData({ ...productFormData, item_id: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
              <div>
                <Label htmlFor="edit_product_price">Price</Label>
                <Input
                  id="edit_product_price"
                  type="number"
                  step="0.01"
                  value={productFormData.price}
                  onChange={(e) => {
                    setProductFormData({ ...productFormData, price: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="edit_product_cost">Cost</Label>
              <Input
                id="edit_product_cost"
                type="number"
                step="0.01"
                value={productFormData.cost}
                onChange={(e) => {
                  setProductFormData({ ...productFormData, cost: e.target.value });
                  setHasUnsavedChanges(true);
                }}
              />
            </div>

            <div>
              <Label htmlFor="edit_product_description">Description</Label>
              <Textarea
                id="edit_product_description"
                value={productFormData.description}
                onChange={(e) => {
                  setProductFormData({ ...productFormData, description: e.target.value });
                  setHasUnsavedChanges(true);
                }}
                rows={3}
              />
            </div>

            {/* Artwork Files Section */}
            {productFormData.item_id && (
              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <Label>Artwork Files ({artworkFiles.length})</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/artwork?search=${productFormData.item_id}`)}
                  >
                    View All Artwork
                  </Button>
                </div>
                
                {artworkFiles.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No artwork files found for SKU: {productFormData.item_id}</p>
                ) : (
                  <div className="space-y-2">
                    {artworkFiles.map((artwork) => (
                      <div
                        key={artwork.id}
                        className="flex items-center gap-3 p-3 border rounded-lg bg-background hover:bg-muted/50 transition-colors"
                      >
                        {artwork.preview_url ? (
                          <SignedImage
                            src={artwork.preview_url}
                            alt={artwork.filename}
                            className="w-12 h-12 object-cover rounded border"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-muted rounded border flex items-center justify-center">
                            <FileImage className="h-6 w-6 text-muted-foreground" />
                          </div>
                        )}
                        
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{artwork.filename}</p>
                          <div className="flex items-center gap-2 mt-1">
                            {artwork.is_approved ? (
                              <Badge variant="default" className="text-xs bg-success">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Approved
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-xs">
                                <Clock className="h-3 w-3 mr-1" />
                                Pending Approval
                              </Badge>
                            )}
                            <span className="text-xs text-muted-foreground">
                              {new Date(artwork.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                        
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => { const signed = await getSignedArtworkUrl(artwork.artwork_url); if (signed) window.open(signed, "_blank"); }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => {
              if (hasUnsavedChanges) {
                setShowUnsavedChangesDialog(true);
              } else {
                setShowEditProductDialog(false);
                setEditingProduct(null);
                setProductFormData({
                  name: "",
                  state: "",
                  item_id: "",
                  description: "",
                  price: "",
                  cost: "",
                });
                setProductFormErrors({});
              }
            }}>
              Cancel
            </Button>
            <Button onClick={handleUpdateProduct} disabled={creatingProduct}>
              {creatingProduct ? "Updating..." : "Update Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unsaved Changes Dialog */}
      <AlertDialog open={showUnsavedChangesDialog} onOpenChange={setShowUnsavedChangesDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes. Are you sure you want to close without saving?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowUnsavedChangesDialog(false)}>
              Continue Editing
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setShowUnsavedChangesDialog(false);
              setShowEditProductDialog(false);
              setEditingProduct(null);
              setHasUnsavedChanges(false);
              setProductFormData({
                name: "",
                state: "",
                item_id: "",
                description: "",
                price: "",
                cost: "",
              });
              setProductFormErrors({});
            }}>
              Discard Changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Upload Dialog */}
      <Dialog open={showBulkUploadDialog} onOpenChange={setShowBulkUploadDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Bulk Upload Products for {customer.name}</DialogTitle>
            <DialogDescription>
              Upload a CSV file to create multiple products at once
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 flex-1 overflow-y-auto">
            {/* Upload Section */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="csv-upload">Upload CSV File</Label>
                <Button 
                  variant="link" 
                  size="sm" 
                  onClick={downloadCsvTemplate}
                  className="h-auto p-0"
                >
                  Download Template
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  id="csv-upload"
                  type="file"
                  accept=".csv"
                  onChange={handleCsvUpload}
                  disabled={uploadingBulk}
                  className="flex-1"
                />
                {uploadingBulk && (
                  <Badge variant="outline" className="flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Parsing with AI...
                  </Badge>
                )}
                {csvFile && !uploadingBulk && (
                  <Badge variant="outline" className="flex items-center gap-1">
                    <FileSpreadsheet className="h-3 w-3" />
                    {csvFile.name}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                AI will intelligently parse column names - they don't need to be exact. Works with variations like "Product Name", "name", "product_name", etc.
              </p>
            </div>

            {/* Errors */}
            {csvErrors.length > 0 && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <p className="font-semibold mb-1">Found {csvErrors.length} error(s):</p>
                  <ul className="list-disc list-inside text-sm">
                    {csvErrors.slice(0, 5).map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                    {csvErrors.length > 5 && (
                      <li>... and {csvErrors.length - 5} more errors</li>
                    )}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {/* Preview */}
            {csvData.length > 0 && (
              <div className="space-y-2">
                <Label>Preview ({csvData.length} products)</Label>
                <ScrollArea className="h-[300px] border rounded-md">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>State</TableHead>
                        <TableHead>Item ID</TableHead>
                        <TableHead>Price</TableHead>
                        <TableHead>Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {csvData.map((row, index) => (
                        <TableRow key={index}>
                          <TableCell className="font-medium">{row.name}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{row.state || "general"}</Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{row.item_id || "-"}</TableCell>
                          <TableCell>{row.price ? `$${row.price}` : "-"}</TableCell>
                          <TableCell>{row.cost ? `$${row.cost}` : "-"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setShowBulkUploadDialog(false);
                setCsvFile(null);
                setCsvData([]);
                setCsvErrors([]);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleBulkCreate}
              disabled={uploadingBulk || csvData.length === 0 || csvErrors.length > 0}
            >
              {uploadingBulk ? "Creating..." : `Create ${csvData.length} Products`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Product Confirmation Dialog */}
      <AlertDialog open={showDeleteProductDialog} onOpenChange={setShowDeleteProductDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{productToDelete?.name}"? This action cannot be undone.
              This will also remove any associated product states and artwork files.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setProductToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteProduct}
              disabled={deletingProduct}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingProduct ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add/Edit Address Dialog */}
      <Dialog open={showAddAddressDialog} onOpenChange={(open) => {
        setShowAddAddressDialog(open);
        if (!open) {
          setEditingAddress(null);
          resetAddressForm();
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingAddress ? 'Edit Address' : 'Add New Address'}</DialogTitle>
            <DialogDescription>
              {editingAddress ? 'Update the address details' : 'Add a new shipping or billing address'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label htmlFor="addr_name">Address Name *</Label>
                <Input
                  id="addr_name"
                  value={addressFormData.name}
                  onChange={(e) => setAddressFormData({ ...addressFormData, name: e.target.value })}
                  placeholder="e.g., Headquarters, Warehouse"
                />
              </div>
              <div>
                <Label htmlFor="addr_type">Type</Label>
                <Select 
                  value={addressFormData.address_type} 
                  onValueChange={(value) => setAddressFormData({ ...addressFormData, address_type: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="shipping">Shipping</SelectItem>
                    <SelectItem value="billing">Billing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Checkbox
                  id="addr_default"
                  checked={addressFormData.is_default}
                  onCheckedChange={(checked) => setAddressFormData({ ...addressFormData, is_default: checked as boolean })}
                />
                <Label htmlFor="addr_default" className="cursor-pointer">Set as default</Label>
              </div>
            </div>
            
            <Separator />
            
            <div className="space-y-3">
              <div>
                <Label htmlFor="addr_street">Street Address *</Label>
                <Input
                  id="addr_street"
                  value={addressFormData.street}
                  onChange={(e) => setAddressFormData({ ...addressFormData, street: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label htmlFor="addr_city">City</Label>
                  <Input
                    id="addr_city"
                    value={addressFormData.city}
                    onChange={(e) => setAddressFormData({ ...addressFormData, city: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="addr_state">State</Label>
                  <Input
                    id="addr_state"
                    value={addressFormData.state}
                    onChange={(e) => setAddressFormData({ ...addressFormData, state: e.target.value.toUpperCase() })}
                    maxLength={2}
                  />
                </div>
                <div>
                  <Label htmlFor="addr_zip">ZIP</Label>
                  <Input
                    id="addr_zip"
                    value={addressFormData.zip}
                    onChange={(e) => setAddressFormData({ ...addressFormData, zip: e.target.value })}
                  />
                </div>
              </div>
            </div>
            
            <Separator />
            
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Contact for this address (optional)</p>
              <div>
                <Label htmlFor="addr_contact_name">Contact Name</Label>
                <Input
                  id="addr_contact_name"
                  value={addressFormData.customer_name}
                  onChange={(e) => setAddressFormData({ ...addressFormData, customer_name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="addr_contact_email">Email</Label>
                  <Input
                    id="addr_contact_email"
                    type="email"
                    value={addressFormData.customer_email}
                    onChange={(e) => setAddressFormData({ ...addressFormData, customer_email: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor="addr_contact_phone">Phone</Label>
                  <Input
                    id="addr_contact_phone"
                    value={addressFormData.customer_phone}
                    onChange={(e) => setAddressFormData({ ...addressFormData, customer_phone: e.target.value })}
                  />
                </div>
              </div>
            </div>
            
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => {
                setShowAddAddressDialog(false);
                setEditingAddress(null);
                resetAddressForm();
              }}>
                Cancel
              </Button>
              <Button onClick={handleSaveAddress} disabled={savingAddress}>
                {savingAddress ? "Saving..." : (editingAddress ? "Update Address" : "Save Address")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerDetail;